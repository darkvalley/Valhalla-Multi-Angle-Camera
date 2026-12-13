import fs from "node:fs";
import {PRESET_CATALOG} from "../frontend_21521/v21521/pose_catalog.js";
const records=PRESET_CATALOG.map(({make,checkContacts,...record})=>({...record,pose:make()}));
fs.writeFileSync(new URL("../pose_library_presets.json",import.meta.url),JSON.stringify(records,null,2)+"\n");
console.log("Wrote "+records.length+" built-in presets.");
