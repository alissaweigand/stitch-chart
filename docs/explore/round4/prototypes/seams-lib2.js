const {studioPage, openEnd} = require('./lib');
const MAKE = {
 scarf:`(()=>{const g=grid(40,504).fill(YARN.cream).stripes(14,[YARN.navy,YARN.cream,'#B5533C',YARN.cream]);return patternFrom('Scarf',g,false,'',null,'scarf')})()`,
 hat:`(()=>{const g=hat().stripes(6,[YARN.cream,YARN.sky],14).rowsOf(0,13,YARN.navy);return patternFrom('Hat',g,true,'',null,'hat')})()`,
 blanket:`(()=>{const g=grid(240,420);g.each((x,y)=>g.set(x,y,(Math.floor(x/30)+Math.floor(y/42))%2?'#2F5D62':YARN.cream));g.frame(8,'#B5533C');return patternFrom('Blanket',g,false,'',null,'blanket')})()`,
};
async function open(kind,size=[1440,900]){
 const pg = await studioPage({viewport:{width:size[0],height:size[1]}, reducedMotion:'reduce', preset:['Scarf','Simple scarf']});
 await pg.evaluate(src=>{const p=eval(src); save(); openPattern(p);}, MAKE[kind]); await pg.waitForTimeout(500);
 await openEnd(pg); await pg.waitForTimeout(600); return pg;
}
module.exports={open};
