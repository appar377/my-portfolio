import fs from "node:fs";
import {createRequire} from "node:module";
import emit from "./emit.mjs";
const sharp = createRequire(import.meta.url)("sharp");
const src = (id) => "optics/proofs/" + id + ".png";
fs.mkdirSync("output",{recursive:true});
const crops = {
  "car": ["artboard",302,501,323,216],
  "car-mobile": ["mobile",534,246,468,234],
  "rollers": ["work",529,391,460,233],
  "prism": ["work",35,762,460,239],
  "stairs": ["work",529,762,460,239],
  "letters": ["work",35,1131,460,239],
  "cards": ["work",529,1131,460,239],
  "arch": ["artboard",973,451,332,343],
  "paper": ["journey",380,1450,507,324],
  "steps-mobile": ["mobile",1050,345,467,240],
  "steps": ["journey",60,1262,802,140],
  "glass": ["process",0,352,1024,476],
};
async function main() {
  for(const file of fs.readdirSync("optics/proofs")){
    const {width,height}=await sharp("optics/proofs/"+file).metadata();
    console.log("PROOF",file,width,height);
  }
  for(const [name,[id,left,top,width,height]] of Object.entries(crops)) {
    const path="output/"+name+".webp";
    const crop = sharp(src(id)).extract({left,top,width,height});
    if (name === "paper") {
      const clip = '<svg width="507" height="324"><path fill="white" d="M0 241 Q89 205 144 136 Q230 24 262 22 L506 0 V324 H0Z"/></svg>';
      crop.composite([{input:Buffer.from(clip),blend:"dest-in"}]);
    }
    await crop.webp({quality:95,effort:6,smartSubsample:true}).toFile(path);
    emit(path);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
