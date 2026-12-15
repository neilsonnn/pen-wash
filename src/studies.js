import { defaultCharacterTiming } from './character-time.js'
import {fitMeasurements} from './figure-fit.js'
import {defaultRedraw,defaultInkRedraw} from './wash-cycle.js'
import { createCornell } from './cornell.js'
import { blueBoss } from './blue-boss.js'
import { createBoss,bossSections } from './boss.js'

const portrait=new URL('../reference/blue-boss.jpg',import.meta.url).href
const boss=new URL('../reference/mob-boss.jpg',import.meta.url).href

export const light = (angle,elevation,tint,glint,shade=1,spec=1,edge=.13)=>({angle,elevation,tint,glint,shade,spec,edge})

// The picker, numbered shortcuts and reel share this order.
export const studies=[
  {id:'cornell',title:'Cornell box',scale:.24,create:createCornell,paper:'#faf7ef',
    figure:light(0,75,'#9089a9','#fff8de',.92,1.2,.19),
    environment:light(0,75,'#948fa9','#fff7df',.88,.78,.15),
    style:{cast:1,nib:.7,grain:1.02,wet:1.19,rough:1.05,scrawl:.56,warp:.75,breaks:.25,bleed:1.05,underwash:1.27,registration:.78,
      dark:true,blackWash:1,leftCut:0,unpaint:0,sourceSize:1,power:1,bounce:1,notes:false}},
  {id:'blue-boss',title:'Blue boss',ref:portrait,scale:.0017,create:blueBoss,paper:'#fbfaf7',
    figure:light(-39,23,'#a5b3c8','#d8ecfc',.88,.57,.04),
    style:{worldCut:.058,clipSpace:'world',bottomCut:.04,clipRough:0,clipModels:true,surfaces:.36,
      brush:'filbert',brushSize:1.46,pooling:1.1,nib:.69,grain:.76,wet:.83,salt:1.24,rough:.91,bleed:.61,breaks:.15,inkTint:.83,underwash:.89,density:1.08,registration:.47,scrawl:.39,warp:.3}},
  {id:'boss', title:'Mob boss', ref:boss,scale:.0017,create:createBoss,sections:bossSections,paper:'#fffefe',
    figure:light(-33,29,'#bb8270','#fff1cf',.78,.65,-.08),
    // Sixteen heights across the drawing, relative to the paper cut.
    lowerEdge:[-106,-82,-29,24,11,64,66,35,14,3,-8,-22,-26,-16,-23,17],
    style:{supportingPortraits:false,clipSpace:'world',bottomCut:.1,pooling:1.16,wetBands:1.28,bristles:.79,cast:.22,nib:.59,inkTint:.86,grain:.56,wet:.62,salt:1.58,rough:.76,scrawl:.255,warp:.38,breaks:.175,bleed:.52,underwash:.63,registration:.38}},
]

export function initial(study) {
  return {
    ...(study.sections?{shape:fitMeasurements(study.sections),gaze:'idle'}:{}),
    topology:false,brush:'flat',pooling:.74,brushSize:1,wetBands:1,bristles:1,
    palette:0,backwash:0,strategy:2,blank:[],lineOnly:false,coverage:1,redraw:defaultRedraw,repaintMotion:true,
    ...defaultCharacterTiming,inkRedraw:defaultInkRedraw,inkVariation:1,refresh24:true,cameraRedraw:false,cardRhythm:'fours',redrawOffset:0,viewAware:true,
    distortion:0,fisheye:0,framing:1,horizon:0,underwash:.72,registration:.54,scrawl:.32,warp:.18,
    clipSpace:'off',bottomCut:.1,clipRoll:0,clipTilt:0,clipRough:.81,clipModels:false,clipProfile:true,
    linkPaper:false,vignette:0,surfaces:.89,patchSize:1,torn:.77,softness:.12,keepInk:true,worldCut:0,slope:0,
    cast:0,world:false,authored:true,cut:0,density:1,pen:'#292530',inkTint:.73,marks:[],radius:36,
    figure:{...(study.figure||study.environment)},environment:{...(study.environment||study.figure)},
    ...(study.figure?{
      cardOrbit:true,cardLock:false,animationRhythm:'threes',cameraRedraw:true,redrawOffset:4
    }:{}),
    ...study.style
  }
}
