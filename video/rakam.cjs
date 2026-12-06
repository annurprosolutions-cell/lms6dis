const { chromium } = require('playwright');
const fs=require('fs');
const [,, mula, tamat, dir] = process.argv;
const FPS=30;
(async()=>{
 fs.mkdirSync(dir,{recursive:true});
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1920,height:1080}});
 await p.goto('file:///home/user/lms6dis/video/adegan.html'); await p.waitForTimeout(500);
 for(let f=+mula; f<+tamat; f++){
  await p.evaluate(t=>window.render(t), f/FPS);
  await p.screenshot({path:`${dir}/f${String(f).padStart(5,'0')}.jpg`,type:'jpeg',quality:92});
 }
 await b.close();
})();
