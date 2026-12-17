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
function verifyEnvelope(raw,keyHex,expectedTag){
 const value=JSON.parse(raw);
 assert.equal(value.schema,1);
 assert.match(value.payload,/^(?:[a-f0-9]{2}){1,8192}$/i);
 assert.match(value.signature,/^[a-f0-9]{128}$/i);
 const key=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:Buffer.from(keyHex,'hex').toString('base64url')},format:'jwk'});
 const payload=Buffer.from(value.payload,'hex');
 assert(verify(null,payload,key,Buffer.from(value.signature,'hex')),'Invalid update signature');
 const manifest=JSON.parse(payload.toString('utf8'));
 assert.equal(manifest.repository,'Zudin987/MrEz-A2Companion');
 assert.equal(manifest.tag_name,expectedTag);
 assert.equal(manifest.draft,false);assert.equal(manifest.prerelease,false);
 assert.equal(manifest.assets.length,1);
 const asset=manifest.assets[0];
 assert(Number.isSafeInteger(asset.id)&&asset.id>0);
 assert(Number.isSafeInteger(asset.size)&&asset.size>0);
 assert.match(asset.digest,/^sha256:[a-f0-9]{64}$/);
 assert.equal(asset.state,'uploaded');
 return manifest;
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
}else if(command==='verify'){
 if(args.length!==2)throw Error('Usage: node scripts/update-signing.mjs verify <signed-envelope.json> <expected-tag>');
 verifyEnvelope(readFileSync(args[0],'utf8'),pinnedPublic(),args[1]);
 console.log('PASS deployed signed update manifest for '+args[1]);
}else if(command==='self-test'){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),body=Buffer.from('{"version":"1.12.1"}');
 const value=JSON.parse(envelope(body,privateKey,publicHex(privateKey)));
 const sig=Buffer.from(value.signature,'hex');
 assert(verify(null,Buffer.from(value.payload,'hex'),publicKey,sig));
 assert(!verify(null,Buffer.from('{"version":"9.9.9"}'),publicKey,sig));
 assert.throws(()=>envelope(body,privateKey,'00'.repeat(32)));
 const manifest={repository:'Zudin987/MrEz-A2Companion',tag_name:'v1.2.3',draft:false,prerelease:false,assets:[{id:1,size:100,digest:'sha256:'+'a'.repeat(64),state:'uploaded'}]};
 const signed=envelope(Buffer.from(JSON.stringify(manifest)),privateKey,publicHex(privateKey));
 verifyEnvelope(signed,publicHex(privateKey),'v1.2.3');
 assert.throws(()=>verifyEnvelope(signed,publicHex(privateKey),'v1.2.4'));
 const bad=JSON.parse(signed);bad.signature='00'.repeat(64);
 assert.throws(()=>verifyEnvelope(JSON.stringify(bad),publicHex(privateKey),'v1.2.3'));
 assert.match(pinnedPublic(),/^[a-f0-9]{64}$/);
 console.log('PASS signed update envelope, tamper rejection and key matching');
}else throw Error('Usage: node scripts/update-signing.mjs init|check-key|sign|verify|self-test');
