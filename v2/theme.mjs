import {fileURLToPath} from 'node:url'
import {copyFoundations} from 'toe-beans-ui/static'

// Serve the original font, logo and favicon URLs from the same origin.
copyFoundations(fileURLToPath(new URL('./public/', import.meta.url)), {brand:true})
