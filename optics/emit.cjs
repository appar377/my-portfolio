// Encode the generated, public site assets in recoverable blocks for the Git writer.
const fs = require("node:fs");
const {createHash} = require("node:crypto");
function emit(path) {
  if (!/^output\/[a-z0-9-]+\.(webp|png|bin|svg|woff2|txt|css|json|jpg)$/.test(path)) throw Error("asset path");
  const data = fs.readFileSync(path);
  const encoded = data.toString("base64");
  const digest = createHash("sha1").update("blob " + data.length + "\0").update(data).digest("hex");
  const name = path.slice("output/".length);
  console.log("ASSET", name, encoded.length, digest);
  for(let i=0; i<encoded.length; i+=3800)
    console.log("BLOCK",name,i,encoded.slice(i,i+3800));
}
module.exports = emit;
