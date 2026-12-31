import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Map as MlMap } from 'maplibre-gl';

interface MapCtx {
  map: MlMap | null;
  setMap: (m: MlMap | null) => void;
}

const Ctx = createContext<MapCtx>({ map: null, setMap: () => undefined });

export function MapProvider({ children }: { children: ReactNode }) {
  const [map, setMap] = useState<MlMap | null>(null);
  return <Ctx.Provider value={{ map, setMap }}>{children}</Ctx.Provider>;
}

/** The MapLibre instance once its style has loaded, otherwise null. */
export const useMap = () => useContext(Ctx).map;
export const useSetMap = () => useContext(Ctx).setMap;
