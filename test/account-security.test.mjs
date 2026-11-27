import test from 'node:test';
import assert from 'node:assert/strict';
import {createTemporaryPassword, hashPassword, normalizePermissions, publicAccount, validEmail, validUsername, verifyPassword} from '../account-security.mjs';

test('generated passwords follow the 12-character word and symbol format and use salted scrypt hashes', () => {
  const first = createTemporaryPassword();
  const second = createTemporaryPassword();
  assert.match(first, /^[A-Za-z]{4}[!@#$%&*?][A-Za-z]{5}\d{2}$/);
  assert.notEqual(first, second);
  const credentials = hashPassword(first);
  assert.ok(verifyPassword(first, credentials));
  assert.equal(verifyPassword(second, credentials), false);
  assert.notEqual(credentials.passwordHash, first);
});

test('permissions are allowlisted and account projections hide password hashes', () => {
  assert.deepEqual(normalizePermissions({editStats:true,manageUsers:true}), {
    adminPortal:false, editRoster:false, editGames:false, editStats:true, editTeamColors:false,
    editDeflections:false, editStaff:false, editContent:false, refreshStats:false,
  });
  const safe = publicAccount({id:'u1',username:'coach1',passwordSalt:'salt',passwordHash:'hash',permissions:{editStats:true}});
  assert.equal(Object.hasOwn(safe,'passwordSalt'), false);
  assert.equal(Object.hasOwn(safe,'passwordHash'), false);
  assert.equal(safe.permissions.editStats, true);
  assert.equal(safe.permissions.editTeamColors, false);
  assert.equal(normalizePermissions({editTeamColors:true}).editTeamColors,true);
});

test('usernames and email addresses are validated before storage', () => {
  assert.equal(validUsername('coach.jones'), true);
  assert.equal(validUsername('BKBadmin'), true);
  assert.equal(validUsername('ab'), false);
  assert.equal(validUsername('has spaces'), false);
  assert.equal(validEmail('coach@example.org'), true);
  assert.equal(validEmail('not-an-email'), false);
});
