/* Deterministic safety and recovery checks, no browser or dependencies. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const m=new Function(['categories.js','engine.js'].map(p=>fs.readFileSync(path.join(root,p),'utf8')).join('\n')+'\nreturn {reading,CATEGORY_DATA,candidateFeatures,rankFeatures,READING_CACHE,encodeWord,alignRecovery,CHANNELS,KEY_COUNT,touchMatrix}')();
const cases=[
 ['ppesdzk','pedro'],['epdroo','pedro'],['marfcokks','marcos'],['mraocs','marcos'],
 ['edqufsi','eduardo'],['duarddo','eduardo'],['roriog','rodrigo'],['agrjva','patrícia'],['aleadr','alexandre'],
 ['laaarjw','maria'],['qmfonilll','antônio'],['cvsffoos','carlos']
];
for(const [typed,word] of cases)assert.equal(m.reading(typed,'names').alts[0],word,typed);
assert.deepEqual(m.reading('Flebuan','names').alts,[]);
assert.deepEqual(m.reading('Eduardq','names').alts,['Eduarda']);
assert.deepEqual(m.reading('maira','names').alts,['maíra']);
assert.deepEqual(m.reading('Girafa','animals').alts,['Girafa']);
assert.deepEqual(m.reading('estadosunidos','countries').alts,['estados unidos']);
for(const [raw,cat] of [['hospital','objects'],['serviço','objects'],['qqqqqqqqqqqqqqqq','names'],['123','countries'],['','objects'],['@!','animals'],['a','countries']])assert.deepEqual(m.reading(raw,cat).alts,[],raw);
const evidence=[[.09375,.375],[-.15625,.3125],[.125,.0625],[.21875,-.34375],[.375,-.3125],[.4375,-.4375]].map(([x,y])=>({x,y,aspect:(54/39)**2}));
assert.equal(m.reading('roavio','names').alts[0],'otávio');
assert.equal(m.reading('roavio','names',evidence).alts[0],'flávio');
assert.equal(m.reading('roavio','names').alts[0],'otávio','touch results never enter the string cache');
assert.deepEqual(m.reading('Eduarda','names',Array(7).fill({x:.49,y:.49})).alts,['Eduarda']);
assert.deepEqual(m.reading('roavio','names',evidence.slice(1)).alts,m.reading('roavio','names').alts,'length mismatch ignores evidence');
assert.deepEqual(m.reading('roavio','names',Array(6).fill({x:Infinity,y:NaN})).alts,m.reading('roavio','names').alts);
assert.deepEqual(m.reading('roavio','names',Array(6).fill({x:0,y:0})).alts,m.reading('roavio','names').alts);
const word=m.encodeWord('eduardo'),typed=m.encodeWord('duarddo'),paths=[];
m.alignRecovery(typed,word,x=>paths.push(x),{pairs:new Int16Array(typed.length),scores:new Float64Array(m.CHANNELS.length)});
assert(paths.some(p=>p.mixed===1&&p.gap===2&&p.omission===1),'separated omission and extra tap');
// A simple distant substitution cannot be reinterpreted as a same-position
// omission+insertion; verify the known strict rejection with the new aligner.
const invalid=m.encodeWord('eduardq'),bad=[];
m.alignRecovery(invalid,word,x=>bad.push(x),{pairs:new Int16Array(invalid.length),scores:new Float64Array(m.CHANNELS.length)});
assert(!bad.some(p=>p.gap===2&&p.mixed&&p.changes===0&&p.swap===0));
console.log('Recovery, exact matches, touch evidence, invalid input, cache isolation: OK');
