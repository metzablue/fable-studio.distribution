
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const ROOT = __dirname
const FILES_DIR = path.join(ROOT, 'files')

const BASE_URL =
    'https://raw.githubusercontent.com/metzablue/fable-studio.distribution/main/files'

const modules = []

function getMD5(filePath) {
    const content = fs.readFileSync(filePath)
    return crypto.createHash('md5').update(content).digest('hex')
}

function scanDirectory(directory, type) {
    if (!fs.existsSync(directory)) {
        console.log(`No existe: ${directory}`)
        return
    }

    const entries = fs.readdirSync(directory, { withFileTypes: true })

    for (const entry of entries) {
        const fullPath = path.join(directory, entry.name)

        if (entry.isDirectory()) {
            scanDirectory(fullPath, type)
            continue
        }

        const relativePath = path.relative(FILES_DIR, fullPath)
            .split(path.sep)
            .join('/')

        const stat = fs.statSync(fullPath)

        modules.push({
            id: `fable:${relativePath.replaceAll('/', '.')}`,
            name: entry.name,
            type: 'File',
            artifact: {
                size: stat.size,
                MD5: getMD5(fullPath),
                url: `${BASE_URL}/${relativePath}`,
                path: relativePath
            }
        })

        console.log(`Añadido: ${relativePath}`)
    }
}

scanDirectory(path.join(FILES_DIR, 'mods'), 'mods')
scanDirectory(path.join(FILES_DIR, 'config'), 'config')
const watermediaPath = 'mods/watermedia_binaries-3.0.4.jar'

modules.push({
    id: 'fable:watermedia.binaries',
    name: 'WaterMedia Binaries',
    type: 'File',
    artifact: {
        size: 152516392,
        url: 'https://github.com/metzablue/fable-studio.distribution/releases/download/v1.0.0/watermedia_binaries-3.0.4.jar',
        path: watermediaPath
    }
})

const distribution = {
    version: '1.0.0',
    rss: '',
    servers: [
        {
            id: 'fable-studio',
            name: 'Fable Studio',
            description: 'Modpack oficial de Fable Studio para Minecraft.',
            icon: 'https://raw.githubusercontent.com/metzablue/fable-studio.distribution/main/fable.png',
            version: '1.0.0',
            address: 'localhost',
            minecraftVersion: '1.20.1',
            mainServer: true,
            autoconnect: false,
            modules: modules
        }
    ]
}

fs.writeFileSync(
    path.join(ROOT, 'distribution.json'),
    JSON.stringify(distribution, null, 4)
)

console.log('\n================================')
console.log('DISTRIBUTION.JSON GENERADO')
console.log(`Total de archivos: ${modules.length}`)
console.log('================================')
