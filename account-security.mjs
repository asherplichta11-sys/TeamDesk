import {randomBytes, randomInt, scryptSync, timingSafeEqual} from 'node:crypto';

export const accountPermissions = Object.freeze([
  {key:'adminPortal', label:'Admin portal access'},
  {key:'editRoster', label:'Edit St. X roster'},
  {key:'editGames', label:'Edit schedule and opponent rosters'},
  {key:'editStats', label:'Enter and edit game stats'},
  {key:'editTeamColors', label:'Edit team colors'},
  {key:'editDeflections', label:'Edit deflections'},
  {key:'editStaff', label:'Edit staff'},
  {key:'editContent', label:'Edit site content and history'},
  {key:'refreshStats', label:'Refresh KHSAA and MaxPreps stats'},
]);

const hexBytes = 64;
const fourLetterWords = [
  'able','acre','aged','also','arch','area','army','atom','away','axis','baby','back','bake','ball','band','bank',
  'base','bath','beam','bear','beat','bell','belt','best','bike','bird','blue','boat','body','bold','book','bowl',
  'bulk','burn','calm','camp','card','care','case','cast','cell','chef','chip','city','club','coat','code','cold',
  'come','cook','cool','core','cost','crew','crop','dark','data','date','dawn','deal','deer','desk','diet','dirt',
  'dish','dive','door','down','draw','drop','drum','duck','duty','earn','ease','east','easy','echo','edge','even',
  'exam','exit','face','fact','fair','fall','farm','fast','fear','feed','feel','feet','file','fill','find','fine',
  'fire','firm','fish','five','flag','flat','flow','food','foot','form','free','fuel','full','fund','game','gate',
  'gear','gift','girl','give','glad','glow','goal','gold','golf','good','gray','grew','grow','hair','half','hall',
  'hand','hang','hard','have','head','hear','heat','help','hero','hide','high','hill','hint','hold','hole','home',
  'hope','host','hour','idea','inch','iron','item','join','jump','just','keen','keep','kick','kind','king','kite',
  'knew','know','lake','lamp','land','lane','last','late','lead','leaf','lean','left','lens','less','life','lift',
  'like','lime','line','link','list','live','load','loan','lock','logo','look','lost','love','luck','made','mail',
  'main','make','many','mark','mask','mate','math','meal','mean','meat','meet','menu','mile','milk','mind','mine',
  'mint','miss','mode','moon','more','most','move','much','must','name','navy','near','neat','news','next','nice',
  'nine','node','nose','note','once','only','open','over','pace','pack','page','pair','palm','park','part','pass',
  'past','path','peak','pine','pipe','plan','play','plot','plus','poem','pool','port','pose','post','pull','pure',
  'push','race','rain','rank','rare','rate','read','real','rest','rice','rich','ride','ring','rise','risk','road',
  'rock','role','roll','roof','room','rose','rule','safe','said','salt','same','sand','save','seat','seed','seek',
  'seem','seen','self','sell','send','ship','shop','shot','show','side','sign','silk','sing','site','size','slow',
  'snow','soap','soft','soil','sold','song','soon','sort','soul','star','stay','stem','step','stop','suit','sure',
  'take','tale','tall','team','tell','tend','term','test','text','thin','tide','time','tiny','tone','took','tool',
  'tour','town','tree','true','turn','twin','type','unit','upon','user','vary','vast','very','view','vote','wait',
  'wake','walk','wall','want','warm','wash','wave','ways','weak','wear','week','well','went','west','wide','wild',
  'wind','wing','wise','wish','wood','word','work','yard','year','zero',
];
const fiveLetterWords = [
  'apple','arena','award','beach','bench','black','blade','blaze','block','board','bonus','brave','break','brick',
  'bring','broad','brook','brown','brush','build','burst','cabin','cable','carry','catch','cause','chain','chair',
  'charm','chase','cheer','chest','chief','chill','chime','class','clean','clear','climb','clock','close','cloud',
  'coach','coast','color','court','cover','craft','crate','crazy','cream','creek','cross','crowd','crown','cycle',
  'daily','dance','depth','digit','dodge','dozen','draft','drama','dream','drink','drive','eager','eagle','early',
  'earth','elite','enjoy','entry','equal','event','exact','extra','faith','false','fault','feast','fence','field',
  'fifth','fight','final','flame','flash','fleet','floor','focus','force','forge','frame','fresh','front','fruit',
  'funny','giant','given','glass','globe','glory','grace','grade','grant','grape','grass','great','green','group',
  'guard','guest','guide','habit','happy','heart','hello','hobby','honey','honor','house','human','ideal','image',
  'index','inner','input','issue','ivory','jolly','judge','juice','kayak','kneel','label','labor','later','laugh',
  'layer','learn','least','leave','legal','level','light','limit','local','lucky','lunch','magic','major','maker',
  'march','match','maybe','medal','mercy','metal','meter','might','minor','model','money','month','moral','motor',
  'mount','mouse','movie','music','never','night','noble','noise','north','novel','nurse','ocean','offer','often',
  'olive','orbit','order','other','paint','panel','panic','paper','party','peace','penny','photo','piano','piece',
  'pilot','pitch','place','plain','plane','plant','plate','point','power','press','price','pride','prime','print',
  'prize','proof','proud','pulse','punch','queen','quick','quiet','radio','raise','range','rapid','reach','react',
  'ready','reply','right','river','robot','royal','rugby','ruler','rural','safer','saint','scale','scene','score',
  'scout','serve','shade','shake','shape','share','shark','sharp','shift','shine','shirt','shore','short','sight',
  'skill','sleep','slice','small','smart','smile','smoke','solid','solve','sound','south','space','spare','speak',
  'speed','spell','spend','spice','sport','squad','stack','staff','stage','stair','stand','start','state','steam',
  'steel','stick','stone','storm','story','strip','study','style','sugar','suite','sunny','super','table','teach',
  'thank','theme','there','these','thing','think','third','throw','tiger','title','today','token','topic','total',
  'touch','tower','track','trade','train','trend','trial','trick','troop','truck','truly','trust','truth','under',
  'union','unity','until','upper','urban','value','video','visit','vital','voice','watch','water','wheel','where',
  'white','whole','world','youth','zebra',
];
const passwordSymbols = ['!','@','#','$','%','&','*','?'];

function passwordWord(word) {
  return [...word].map((letter,index) => index===0 ? letter.toUpperCase() : randomInt(2) ? letter.toUpperCase() : letter).join('');
}

export function createTemporaryPassword() {
  const first=fourLetterWords[randomInt(fourLetterWords.length)];
  const second=fiveLetterWords[randomInt(fiveLetterWords.length)];
  const number=String(randomInt(100)).padStart(2,'0');
  const password=`${passwordWord(first)}${passwordSymbols[randomInt(passwordSymbols.length)]}${passwordWord(second)}${number}`;
  if(password.length!==12||passwordPolicyError(password))throw new Error('Generated account password did not match the required format');
  return password;
}

export function passwordPolicyError(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 256) return 'Choose a password with at least 12 characters.';
  if (!/[A-Z]/.test(password)) return 'Add at least one capital letter.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Add at least one special character.';
  if ((password.match(/[0-9]/g) || []).length < 2) return 'Add at least two numbers.';
  return '';
}

export function hashPassword(password) {
  const policyError = passwordPolicyError(password);
  if (policyError) throw new Error(policyError);
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, hexBytes);
  return {passwordSalt:salt.toString('hex'), passwordHash:hash.toString('hex')};
}

export function verifyPassword(password, account) {
  if (typeof password !== 'string' || !/^[a-f0-9]{32}$/i.test(account?.passwordSalt || '') ||
      !/^[a-f0-9]{128}$/i.test(account?.passwordHash || '')) return false;
  const expected = Buffer.from(account.passwordHash, 'hex');
  const actual = scryptSync(password, Buffer.from(account.passwordSalt, 'hex'), hexBytes);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function normalizePermissions(value = {}) {
  return Object.fromEntries(accountPermissions.map(({key}) => [key, value?.[key] === true]));
}

export function publicAccount(account) {
  const {passwordSalt, passwordHash, ...safe} = account;
  return {...safe, isManager:account.isManager===true, permissions:normalizePermissions(account.permissions)};
}

export function validUsername(username) {
  return typeof username === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/.test(username);
}

export function validEmail(email) {
  return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
