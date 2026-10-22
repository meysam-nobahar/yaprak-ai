import type { Fabric, FabricCollection } from '../types/models'
import data from './fabrics.json'

/**
 * The fabric catalog (67 fabrics, 10 collections), built from the supplier photos by yaprak-api/scripts/import-fabrics.mjs.
 * Same data as the API's seed; used only when the app runs without a server.
 */
const now = new Date('2026-01-01')

export const mockCollections: FabricCollection[] = data.collections.map((c) => ({ ...c, createdAt: now }))

export const mockFabrics: Fabric[] = data.fabrics.map((f) => ({
  ...f,
  texture: f.textures[0],
  properties: { ...f.properties } as Fabric['properties'],
  createdAt: now,
  updatedAt: now,
}))
