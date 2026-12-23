import fs from "fs"
import copy from "rollup-plugin-copy-watch"

let modulePath
if (process.env.FOUNDRY_MODULE_OUT) modulePath = process.env.FOUNDRY_MODULE_OUT
else try {
    const { default: foundryPath } = await import("./foundry-path.js")
    modulePath = foundryPath()
} catch {
    modulePath = "./dist"
}
const manifest = JSON.parse(fs.readFileSync("./module.json", "utf-8"))
const moduleId = manifest.id

console.log("Bundling " + moduleId + " to " + modulePath)

// The plugin's own `watch` starts another full copy for every changed file. They run at the same time and crash the build.
const watchCopied = {
    name: "watch-copied-files",
    buildStart() {
        for (const path of ["module.json", "languages", "styles", "templates", "assets"]) {
            const files = fs.statSync(path).isDirectory() ? fs.readdirSync(path, { recursive: true }).map(file => `${path}/${file}`) : [path]
            for (const file of files) if (fs.statSync(file).isFile()) this.addWatchFile(fs.realpathSync(file))
        }
    }
}

export default {
    input: `./src/${moduleId}.mjs`,
    output: {
        file: `${modulePath}/scripts/${moduleId}.mjs`,
        format: "es"
    },
    watch: {
        clearScreen: true
    },
    plugins: [
        copy({
            targets: [
                { src: "module.json", dest: modulePath },
                { src: "languages/*", dest: `${modulePath}/languages` },
                { src: "styles/*", dest: `${modulePath}/styles` },
                { src: "templates", dest: modulePath },
                { src: "assets", dest: modulePath }
            ]
        }),
        watchCopied
    ]
}
