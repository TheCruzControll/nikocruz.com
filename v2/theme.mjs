import {fileURLToPath} from 'node:url'
import {copyFoundations, copyPortfolioModels} from 'toe-beans-ui/static'

// Keep all existing shelf URLs and the local WebGL and software fallbacks.
const output = fileURLToPath(new URL('./public/', import.meta.url))
copyFoundations(output, {brand:true})
copyPortfolioModels(output)
