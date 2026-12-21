
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const ROOT = __dirname
const FILES_DIR = path.join(ROOT, 'files')

const APPDATA = process.env.APPDATA
const MINECRAFT_DIR = path.join(APPDATA, '.minecraft')

const BASE_URL =
    'https://raw.githubusercontent.com/metzablue/fable-studio.distribution/main/files'

const FORGE_BASE_URL =
    'https://raw.githubusercontent.com/metzablue/fable-studio.distribution/main/forge'

const WATERMEDIA_URL =
    'https://github.com/metzablue/fable-studio.distribution/releases/download/v1.0.0/watermedia_binaries-3.0.4.jar'

const FORGE_VERSION = '1.20.1-47.4.32'
const FORGE_ID = `1.20.1-forge-${'47.4.32'}`

const FORGE_MANIFEST_PATH = path.join(
    ROOT,
    'forge',
    `${FORGE_ID}.json`
)

const modules = []

const TEXT_EXTENSIONS = new Set([
    '.json',
    '.json5',
    '.toml',
    '.ini',
    '.properties',
    '.snbt',
    '.xml',
    '.md',
    '.txt',
    '.local',
    '.cfg'
])

function getMD5(content) {
    return crypto
        .createHash('md5')
        .update(content)
        .digest('hex')
}

function getLocalFile(relativePath) {
    return path.join(
        MINECRAFT_DIR,
        'libraries',
        ...relativePath.split('/')
    )
}

async function getFileContent(filePath, relativePath) {
    const extension = path.extname(filePath).toLowerCase()

    // Para texto usamos los bytes reales publicados en GitHub.
    if (TEXT_EXTENSIONS.has(extension)) {
        const url = `${BASE_URL}/${relativePath}`

        const response = await fetch(url)

        if (!response.ok) {
            throw new Error(
                `No se pudo descargar desde GitHub: ${relativePath} (${response.status})`
            )
        }

        return Buffer.from(await response.arrayBuffer())
    }

    // Los archivos binarios se calculan desde el archivo local.
    return fs.readFileSync(filePath)
}

async function scanDirectory(directory) {
    if (!fs.existsSync(directory)) {
        console.log(`No existe: ${directory}`)
        return
    }

    const entries = fs.readdirSync(directory, {
        withFileTypes: true
    })

    for (const entry of entries) {
        const fullPath = path.join(directory, entry.name)

        if (entry.isDirectory()) {
            await scanDirectory(fullPath)
            continue
        }

        const relativePath = path.relative(FILES_DIR, fullPath)
            .split(path.sep)
            .join('/')

        const content = await getFileContent(
            fullPath,
            relativePath
        )

        modules.push({
            id: `fable:${relativePath.replaceAll('/', '.')}`,
            name: entry.name,
            type: 'File',
            artifact: {
                size: content.length,
                MD5: getMD5(content),
                url: `${BASE_URL}/${relativePath}`,
                path: relativePath
            }
        })

        console.log(`Añadido: ${relativePath}`)
    }
}

function createForgeModules() {
    if (!fs.existsSync(FORGE_MANIFEST_PATH)) {
        throw new Error(
            `No se encontró el manifiesto Forge: ${FORGE_MANIFEST_PATH}`
        )
    }

    const forgeManifest = JSON.parse(
        fs.readFileSync(FORGE_MANIFEST_PATH, 'utf8')
    )

    if (forgeManifest.id !== FORGE_ID) {
        throw new Error(
            `Versión Forge incorrecta: ${forgeManifest.id}`
        )
    }

    // Guardar el manifiesto en formato compacto para evitar
    // diferencias de finales de línea al publicarlo.
    const manifestContent = Buffer.from(
        JSON.stringify(forgeManifest),
        'utf8'
    )

    fs.writeFileSync(
        FORGE_MANIFEST_PATH,
        manifestContent
    )

    const versionManifestModule = {
        id: FORGE_ID,
        name: `Forge ${FORGE_VERSION} Version Manifest`,
        type: 'VersionManifest',
        artifact: {
            size: manifestContent.length,
            MD5: getMD5(manifestContent),
            url: `${FORGE_BASE_URL}/${FORGE_ID}.json`
        }
    }

    const forgeLibraries = []

    for (const library of forgeManifest.libraries || []) {
        const artifact = library.downloads?.artifact

        if (!artifact || !artifact.path || !artifact.url) {
            console.log(`Omitida biblioteca sin artifact: ${library.name}`)
            continue
        }

        const parts = library.name.split(':')

        if (parts.length < 3) {
            throw new Error(
                `Identificador Maven no válido: ${library.name}`
            )
        }

        const mavenId = `${parts[0]}:${parts[1]}:${parts[2]}`
        const localPath = getLocalFile(artifact.path)

        if (!fs.existsSync(localPath)) {
            throw new Error(
                `Falta una biblioteca de Forge: ${localPath}`
            )
        }

        const content = fs.readFileSync(localPath)

        forgeLibraries.push({
            id: mavenId,
            name: library.name,
            type: 'Library',
            artifact: {
                size: content.length,
                MD5: getMD5(content),
                url: artifact.url,
                path: artifact.path
            }
        })
    }

    const lowcodePath = path.join(
        MINECRAFT_DIR,
        'libraries',
        'net',
        'minecraftforge',
        'lowcodelanguage',
        FORGE_VERSION,
        `lowcodelanguage-${FORGE_VERSION}.jar`
    )

    if (!fs.existsSync(lowcodePath)) {
        throw new Error(
            `No se encontró lowcodelanguage: ${lowcodePath}`
        )
    }

    const lowcodeContent = fs.readFileSync(lowcodePath)

    const forgeModule = {
        id: `net.minecraftforge:lowcodelanguage:${FORGE_VERSION}`,
        name: `Minecraft Forge ${FORGE_VERSION}`,
        type: 'ForgeHosted',
        artifact: {
            size: lowcodeContent.length,
            MD5: getMD5(lowcodeContent),
            url: `https://maven.minecraftforge.net/net/minecraftforge/lowcodelanguage/${FORGE_VERSION}/lowcodelanguage-${FORGE_VERSION}.jar`
        },
        subModules: [
            versionManifestModule,
            ...forgeLibraries
        ]
    }

    console.log(`\nForge añadido: ${FORGE_VERSION}`)
    console.log(`Bibliotecas Forge: ${forgeLibraries.length}`)

    return forgeModule
}

async function main() {
    console.log('Generando distribución Fable Studio...\n')

    await scanDirectory(path.join(FILES_DIR, 'mods'))
    await scanDirectory(path.join(FILES_DIR, 'config'))

    // WaterMedia alojado en GitHub Releases.
    modules.push({
        id: 'fable:watermedia.binaries',
        name: 'WaterMedia Binaries',
        type: 'File',
        artifact: {
            size: 152516392,
            url: WATERMEDIA_URL,
            path: 'mods/watermedia_binaries-3.0.4.jar'
        }
    })

    // Añadir Forge como cargador.
    modules.push(createForgeModules())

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
                modules
            }
        ]
    }

    fs.writeFileSync(
        path.join(ROOT, 'distribution.json'),
        JSON.stringify(distribution, null, 4)
    )

    console.log('\n================================')
    console.log('DISTRIBUTION.JSON GENERADO')
    console.log(`Módulos principales: ${modules.length}`)
    console.log('================================')
}

main().catch(error => {
    console.error('\nERROR GENERANDO DISTRIBUCIÓN:')
    console.error(error)
    process.exitCode = 1
})

