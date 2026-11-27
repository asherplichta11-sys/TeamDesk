import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {hashPassword} from '../account-security.mjs';

const tempDir=await mkdtemp(path.join(os.tmpdir(),'stx-accounts-test-'));
const original={VERCEL:process.env.VERCEL,NODE_ENV:process.env.NODE_ENV,SITE_LOGIN_USERNAME:process.env.SITE_LOGIN_USERNAME,SITE_LOGIN_PASSWORD_HASH:process.env.SITE_LOGIN_PASSWORD_HASH,SITE_LOGIN_SESSION_KEY:process.env.SITE_LOGIN_SESSION_KEY,ACCOUNTS_FILE:process.env.ACCOUNTS_FILE};
const rootPassword='BKBadmin-test-password-2026';
const rootHash=hashPassword(rootPassword);
Object.assign(process.env,{VERCEL:'0',NODE_ENV:'test',SITE_LOGIN_USERNAME:'BKBadmin',SITE_LOGIN_PASSWORD_HASH:`${rootHash.passwordSalt}:${rootHash.passwordHash}`,SITE_LOGIN_SESSION_KEY:'account-tests-session-key-long-enough',ACCOUNTS_FILE:path.join(tempDir,'accounts.json')});
const {handleRequest}=await import(`../server.mjs?account-test=${Date.now()}`);
after(async()=>{await rm(tempDir,{recursive:true,force:true});for(const [key,value] of Object.entries(original)){if(value===undefined)delete process.env[key];else process.env[key]=value}});

async function call(url,method='GET',bodyValue=null,cookie=''){
  const request={url,method,headers:{cookie},socket:{remoteAddress:'127.0.0.42'},async *[Symbol.asyncIterator](){if(bodyValue!==null)yield Buffer.from(JSON.stringify(bodyValue))}};
  const response={headers:{},status:200,setHeader(key,value){this.headers[key]=value},writeHead(status,headers={}){this.status=status;Object.assign(this.headers,headers)},end(value=''){this.text=String(value)}};
  await handleRequest(request,response);
  return {...response,json:()=>JSON.parse(response.text||'{}')};
}
function cookieFrom(response,name){const values=Array.isArray(response.headers['Set-Cookie'])?response.headers['Set-Cookie']:[response.headers['Set-Cookie']];const item=values.find(value=>value?.startsWith(`${name}=`));assert.ok(item,`missing ${name} cookie`);return item.split(';')[0]}
function both(site,admin){return `${site}; ${admin}`}

test('unknown preset credentials cannot sign in',async()=>{
  assert.equal((await call('/api/login','POST',{username:'UnconfiguredUser',password:'not-configured',scope:'site'})).status,401);
});

test('only BKBadmin manages accounts; temporary credentials rotate and expire sessions',async()=>{
  const rootSite=await call('/api/login','POST',{username:'BKBadmin',password:rootPassword,scope:'site'});
  assert.equal(rootSite.status,200);
  const rootSiteCookie=cookieFrom(rootSite,'stx_site_session');
  const rootAdmin=await call('/api/login','POST',{username:'BKBadmin',password:rootPassword,scope:'admin'},rootSiteCookie);
  const rootAdminCookie=cookieFrom(rootAdmin,'stx_admin_session');
  const rootCookies=both(rootSiteCookie,rootAdminCookie);

  const emptyContent=await call('/api/data','GET',null,rootCookies);
  assert.equal(emptyContent.status,200);
  assert.deepEqual(emptyContent.json().collegeAlumni,[]);


  const created=await call('/api/accounts','POST',{username:'coach.jones',name:'Coach Jones',email:'coach@example.org',permissions:{adminPortal:true,editStats:true}},rootCookies);
  assert.equal(created.status,201);
  const {account,temporaryPassword}=created.json();
  assert.match(temporaryPassword,/^[A-Za-z]{4}[!@#$%&*?][A-Za-z]{5}\d{2}$/);
  assert.equal(account.mustChangePassword,false);
  assert.equal(Object.hasOwn(account,'passwordHash'),false);
  const stored=JSON.parse(await readFile(process.env.ACCOUNTS_FILE,'utf8')).users[0];
  assert.equal(stored.passwordHash===temporaryPassword,false);

  const userSite=await call('/api/login','POST',{username:'coach.jones',password:temporaryPassword,scope:'site'});
  const userSiteCookie=cookieFrom(userSite,'stx_site_session');
  const userAdmin=await call('/api/login','POST',{username:'coach.jones',password:temporaryPassword,scope:'admin'},userSiteCookie);
  assert.equal(userAdmin.status,200);
  const userCookies=both(userSiteCookie,cookieFrom(userAdmin,'stx_admin_session'));
  assert.equal((await call('/api/accounts','GET',null,userCookies)).status,403);
  assert.equal((await call('/api/alumni-scan','POST',{profileId:'not-configured-profile'},userCookies)).status,403);
  assert.ok([401,503].includes((await call('/api/alumni-refresh','GET')).status));

  const reset=await call('/api/accounts/reset-password','POST',{id:account.id},rootCookies);
  assert.equal(reset.status,200);
  assert.equal((await call('/api/session','GET',null,userCookies)).json().authenticated,false);
  const nextPassword=reset.json().temporaryPassword;
  const userAfterReset=await call('/api/login','POST',{username:'coach.jones',password:nextPassword,scope:'site'});
  const userAfterResetCookie=cookieFrom(userAfterReset,'stx_site_session');
  const changed=await call('/api/account/password','POST',{currentPassword:nextPassword,newPassword:'My-new-secure-password-2026'},userAfterResetCookie);
  assert.equal(changed.status,200);
  const changedSiteCookie=cookieFrom(changed,'stx_site_session');
  assert.equal((await call('/api/session','GET',null,changedSiteCookie)).json().user.mustChangePassword,false);
  const changedAdmin=await call('/api/login','POST',{username:'coach.jones',password:'My-new-secure-password-2026',scope:'admin'},changedSiteCookie);
  const changedCookies=both(changedSiteCookie,cookieFrom(changedAdmin,'stx_admin_session'));
  const siteData=JSON.parse(await readFile(new URL('../data/content.json',import.meta.url),'utf8'));
  siteData.site.title='Unauthorized edit';
  assert.equal((await call('/api/data','PUT',siteData,changedCookies)).status,403);
});
