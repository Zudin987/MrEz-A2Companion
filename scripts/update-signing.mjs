// Local provisioning and signed-envelope tooling. Never commit the private key.
import { generateKeyPairSync, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
function publicHex(key){
 const jwk=createPublicKey(key).export({format:'jwk'});
 assert.equal(jwk.crv,'Ed25519');
 return Buffer.from(jwk.x,'base64url').toString('hex');
}
function envelope(payload,key,expectedPublic){
 assert.match(expectedPublic,/^[a-f0-9]{64}$/i);
 assert.equal(publicHex(key),expectedPublic.toLowerCase(),'Signing key does not match pinned public key');
 return JSON.stringify({schema:1,payload:payload.toString('hex'),signature:sign(null,payload,key).toString('hex')})+'\n';
}
function pinnedPublic(){
 const source=readFileSync(new URL('../native/companion_updates.rs',import.meta.url),'utf8');
 const match=source.match(/const UPDATE_PUBLIC_KEY_HEX:&str="([a-f0-9]{64})";/);
 if(!match)throw Error('Missing native pinned update public key');
 return match[1];
}
function configuredPrivate(){
 return createPrivateKey({key:Buffer.from(process.env.COMPANION_UPDATE_SIGNING_KEY||'','base64'),format:'der',type:'pkcs8'});
}
const [command,...args]=process.argv.slice(2);
if(command==='init'){
 if(args.length!==1)throw Error('Usage: node scripts/update-signing.mjs init <private-directory-outside-repo>');
 const dir=resolve(args[0]),root=resolve(process.cwd());
 if(dir===root||dir.startsWith(root+(process.platform==='win32'?'\\':'/')))throw Error('Choose a private directory outside the repository');
 mkdirSync(dir,{recursive:true,mode:0o700});
 const {privateKey}=generateKeyPairSync('ed25519');
 const target=join(dir,'companion-update-private.b64');
 writeFileSync(target,privateKey.export({format:'der',type:'pkcs8'}).toString('base64'),{flag:'wx',mode:0o600});
 console.log('Private key saved locally: '+target);
 console.log('Public key (safe to share): '+publicHex(privateKey));
}else if(command==='check-key'){
 assert.equal(publicHex(configuredPrivate()),pinnedPublic(),'Signing secret does not match pinned public key');
 console.log('Update signing key matches pinned public key');
}else if(command==='sign'){
 if(args.length!==2)throw Error('Usage: node scripts/update-signing.mjs sign <manifest.json> <signed-envelope.json>');
 const privateKey=configuredPrivate();
 const payload=readFileSync(args[0]);if(payload.length>8192)throw Error('Manifest too large');
 JSON.parse(payload.toString('utf8'));
 writeFileSync(args[1],envelope(payload,privateKey,pinnedPublic()),{flag:'wx'});
}else if(command==='self-test'){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),body=Buffer.from('{"version":"1.12.1"}');
 const value=JSON.parse(envelope(body,privateKey,publicHex(privateKey)));
 const sig=Buffer.from(value.signature,'hex');
 assert(verify(null,Buffer.from(value.payload,'hex'),publicKey,sig));
 assert(!verify(null,Buffer.from('{"version":"9.9.9"}'),publicKey,sig));
 assert.throws(()=>envelope(body,privateKey,'00'.repeat(32)));
 assert.match(pinnedPublic(),/^[a-f0-9]{64}$/);
 console.log('PASS signed update envelope, tamper rejection and key matching');
}else throw Error('Usage: node scripts/update-signing.mjs init|check-key|sign|self-test');
