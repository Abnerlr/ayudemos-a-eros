import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDocuments,saveDocumentBatch,appendDocuments } from '../src/document-batch.js';
const files = () => [{name:'placa1.jpg',type:'image/jpeg',size:100},{name:'placa2.png',type:'image/png',size:200}];
test('Agregar imágenes en selecciones separadas conserva las anteriores sin duplicarlas',()=>{
 const [one,two]=files(); const first=appendDocuments([],[one]); const both=appendDocuments(first,[two]);
 assert.equal(first.length,1);assert.deepEqual(both,[one,two]);assert.deepEqual(appendDocuments(both,[{...one}]),both);
 assert.throws(()=>appendDocuments(both,[{name:'malo.exe',type:'unknown',size:1}]),/malo.exe/);assert.equal(both.length,2);
});
test('Guarda dos radiografías con títulos distintos y metadatos compartidos',async()=>{
 const uploads=[],records=[],progress=[];
 const count=await saveDocumentBatch(files(),{title:'Radiografías',category:'radiografia',stage_id:'first'},{upload:async f=>{uploads.push(f.name);return f.name;},save:async(t,id,data)=>{records.push(data);return data.path;},progress:(i,n)=>progress.push([i,n])});
 assert.equal(count,2); assert.equal(uploads.length,2); assert.deepEqual(records.map(r=>r.title),['Radiografías (1 de 2)','Radiografías (2 de 2)']); assert.ok(records.every(r=>r.category==='radiografia'&&r.stage_id==='first')); assert.deepEqual(progress,[[1,2],[2,2]]);
});
test('Un fallo parcial permite reintentar sin duplicar archivos ni documentos',async()=>{
 const selection=files(),cache=new Map();let attempts=0,uploads=0,saves=0;
 const options={cache,upload:async f=>{uploads++;return f.name;},save:async(t,id,data)=>{attempts++;if(data.path==='placa2.png'&&attempts===2)throw new Error('Sin conexión');saves++;return data.path;}};
 await assert.rejects(saveDocumentBatch(selection,{title:'Placas'},options),/1 de 2/);
 assert.equal(await saveDocumentBatch(selection,{title:'Placas'},options),2); assert.equal(uploads,2); assert.equal(saves,2);
});
test('Valida todos los archivos antes de empezar a subir',async()=>{
 let uploaded=false;const invalid=[...files(),{name:'archivo.exe',type:'application/octet-stream',size:10}];
 await assert.rejects(saveDocumentBatch(invalid,{title:'Placas'},{upload:async()=>{uploaded=true;},save:async()=>{}}),/archivo.exe/); assert.equal(uploaded,false);
 assert.throws(()=>validateDocuments([]),/Seleccioná/);assert.throws(()=>validateDocuments([{name:'grande.pdf',type:'application/pdf',size:10485761}]),/10 MB/);
});
