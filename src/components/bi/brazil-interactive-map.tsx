"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface MapCityPoint {
  city: string;
  region: string;
  latitude: number;
  longitude: number;
  searches: number;
  accesses: number;
  total: number;
  lastIp: string;
  topTerm: string;
}

export interface MapRegionStat {
  uf: string;
  searches: number;
  accesses: number;
  total: number;
}

interface BrazilInteractiveMapProps {
  cities: MapCityPoint[];
  regions?: MapRegionStat[];
  selectedRegion: string | null;
  onSelectRegion: (uf: string | null) => void;
}

// Códigos oficiais das 27 Unidades da Federação (IBGE)
const IBGE_CODE_TO_UF: Record<string, { uf: string; name: string }> = {
  "11": { uf: "RO", name: "Rondônia" },
  "12": { uf: "AC", name: "Acre" },
  "13": { uf: "AM", name: "Amazonas" },
  "14": { uf: "RR", name: "Roraima" },
  "15": { uf: "PA", name: "Pará" },
  "16": { uf: "AP", name: "Amapá" },
  "17": { uf: "TO", name: "Tocantins" },
  "21": { uf: "MA", name: "Maranhão" },
  "22": { uf: "PI", name: "Piauí" },
  "23": { uf: "CE", name: "Ceará" },
  "24": { uf: "RN", name: "Rio Grande do Norte" },
  "25": { uf: "PB", name: "Paraíba" },
  "26": { uf: "PE", name: "Pernambuco" },
  "27": { uf: "AL", name: "Alagoas" },
  "28": { uf: "SE", name: "Sergipe" },
  "29": { uf: "BA", name: "Bahia" },
  "31": { uf: "MG", name: "Minas Gerais" },
  "32": { uf: "ES", name: "Espírito Santo" },
  "33": { uf: "RJ", name: "Rio de Janeiro" },
  "35": { uf: "SP", name: "São Paulo" },
  "41": { uf: "PR", name: "Paraná" },
  "42": { uf: "SC", name: "Santa Catarina" },
  "43": { uf: "RS", name: "Rio Grande do Sul" },
  "50": { uf: "MS", name: "Mato Grosso do Sul" },
  "51": { uf: "MT", name: "Mato Grosso" },
  "52": { uf: "GO", name: "Goiás" },
  "53": { uf: "DF", name: "Distrito Federal" },
};

interface GeoJsonFeature {
  type: "Feature";
  properties: { codarea?: string };
  geometry:
    | { type: "Polygon"; coordinates: number[][][] }
    | { type: "MultiPolygon"; coordinates: number[][][][] };
}

interface GeoJsonCollection {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
}

// Projeção equiretangular calibrada exatamente para os limites oficiais do Brasil (IBGE)
const VIEW_W = 560;
const VIEW_H = 540;
const MIN_LNG = -74.5;
const MAX_LNG = -34.2;
const MAX_LAT = 5.6;
const MIN_LAT = -34.1;

function projectBrazil(lat: number, lng: number): { x: number; y: number } {
  const clampedLng = Math.min(MAX_LNG, Math.max(MIN_LNG, lng));
  const clampedLat = Math.min(MAX_LAT, Math.max(MIN_LAT, lat));
  const x = ((clampedLng - MIN_LNG) / (MAX_LNG - MIN_LNG)) * (VIEW_W - 36) + 18;
  const y = ((MAX_LAT - clampedLat) / (MAX_LAT - MIN_LAT)) * (VIEW_H - 36) + 18;
  return { x, y };
}

function ringToSvgPath(ring: number[][]): string {
  if (!ring || ring.length === 0) return "";
  return (
    ring
      .map(([lng, lat], idx) => {
        const { x, y } = projectBrazil(lat, lng);
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ") + " Z"
  );
}

function geometryToSvgPath(geometry: GeoJsonFeature["geometry"]): string {
  if (geometry.type === "Polygon") {
    return geometry.coordinates.map(ringToSvgPath).join(" ");
  }
  return geometry.coordinates
    .map((poly) => poly.map(ringToSvgPath).join(" "))
    .join(" ");
}

function computeCentroid(geometry: GeoJsonFeature["geometry"]): { x: number; y: number } {
  // Usa o maior anel para posicionar a sigla da UF no centro visual do estado
  let largestRing: number[][] = [];
  if (geometry.type === "Polygon") {
    largestRing = geometry.coordinates[0] ?? [];
  } else {
    for (const poly of geometry.coordinates) {
      if ((poly[0]?.length ?? 0) > largestRing.length) {
        largestRing = poly[0] ?? [];
      }
    }
  }
  if (largestRing.length === 0) return { x: 280, y: 270 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [lng, lat] of largestRing) {
    const { x, y } = projectBrazil(lat, lng);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

interface StatePathShape {
  uf: string;
  name: string;
  d: string;
  cx: number;
  cy: number;
}

export function BrazilInteractiveMap({
  cities,
  regions,
  selectedRegion,
  onSelectRegion,
}: BrazilInteractiveMapProps) {
  const [stateShapes, setStateShapes] = useState<StatePathShape[]>([]);
  const [hoveredUf, setHoveredUf] = useState<string | null>(null);
  const [hoveredCity, setHoveredCity] = useState<MapCityPoint | null>(
    cities[0] ?? null
  );

  useEffect(() => {
    setHoveredCity(cities[0] ?? null);
  }, [cities]);

  useEffect(() => {
    let active = true;
    fetch("/geo/brasil-uf-ibge.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((geo: GeoJsonCollection | null) => {
        if (!active || !geo?.features) return;
        const parsed: StatePathShape[] = [];
        for (const f of geo.features) {
          const code = String(f.properties?.codarea ?? "");
          const meta = IBGE_CODE_TO_UF[code];
          if (!meta) continue;
          const d = geometryToSvgPath(f.geometry);
          const { x: cx, y: cy } = computeCentroid(f.geometry);
          parsed.push({ uf: meta.uf, name: meta.name, d, cx, cy });
        }
        setStateShapes(parsed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const regionStatsMap = useMemo(() => {
    const map = new Map<string, MapRegionStat>();
    if (regions && regions.length > 0) {
      for (const r of regions) {
        map.set(r.uf.toUpperCase(), r);
      }
    } else {
      for (const c of cities) {
        const uf = (c.region || "").toUpperCase();
        const prev = map.get(uf) ?? { uf, searches: 0, accesses: 0, total: 0 };
        prev.searches += c.searches;
        prev.accesses += c.accesses;
        prev.total += c.total;
        map.set(uf, prev);
      }
    }
    return map;
  }, [regions, cities]);

  const maxRegionTotal = Math.max(
    1,
    ...Array.from(regionStatsMap.values()).map((r) => r.total)
  );
  const maxCityTotal = Math.max(1, ...cities.map((c) => c.total));

  const getStateFill = (uf: string, isSelected: boolean, isHovered: boolean): string => {
    if (isSelected) return "#1e3a8a";
    const stat = regionStatsMap.get(uf);
    if (!stat || stat.total === 0) {
      return isHovered ? "#e2e8f0" : "#f1f5f9";
    }
    const ratio = stat.total / maxRegionTotal;
    if (ratio >= 0.7) return isHovered ? "#1d4ed8" : "#2563eb";
    if (ratio >= 0.35) return isHovered ? "#3b82f6" : "#60a5fa";
    return isHovered ? "#93c5fd" : "#bfdbfe";
  };

  const activeUfInfo = useMemo(() => {
    const targetUf = hoveredUf ?? selectedRegion;
    if (!targetUf) return null;
    const shape = stateShapes.find((s) => s.uf === targetUf);
    const stat = regionStatsMap.get(targetUf);
    return {
      uf: targetUf,
      name: shape?.name ?? targetUf,
      total: stat?.total ?? 0,
      accesses: stat?.accesses ?? 0,
      searches: stat?.searches ?? 0,
    };
  }, [hoveredUf, selectedRegion, stateShapes, regionStatsMap]);

  return (
    <div className="relative flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-border/80 bg-gradient-to-b from-slate-50/80 to-white p-3">
        <div className="mb-1 flex items-center justify-between text-[10.5px] text-muted-foreground">
          <span className="font-medium">
            Base Cartográfica Oficial: <strong>IBGE (Malha 27 UFs)</strong>
          </span>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs border border-slate-300 bg-slate-100" />
            <span>0</span>
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-200" />
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-400" />
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-600" />
            <span>+ acessos</span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="mx-auto h-[330px] w-full max-w-[440px] select-none sm:h-[370px]"
          role="img"
          aria-label="Mapa oficial do IBGE com as 27 UFs e origem real dos acessos"
        >
          {/* Polígonos oficiais das 27 UFs do IBGE */}
          {stateShapes.map((st) => {
            const isSelected = selectedRegion === st.uf;
            const isHovered = hoveredUf === st.uf;
            const stat = regionStatsMap.get(st.uf);
            const hasEvents = Boolean(stat && stat.total > 0);
            return (
              <g
                key={st.uf}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredUf(st.uf)}
                onMouseLeave={() => setHoveredUf(null)}
                onClick={() => onSelectRegion(isSelected ? null : st.uf)}
              >
                <path
                  d={st.d}
                  fill={getStateFill(st.uf, isSelected, isHovered)}
                  stroke={isSelected ? "#ffffff" : "#94a3b8"}
                  strokeWidth={isSelected ? 1.8 : 0.8}
                  strokeLinejoin="round"
                  className="transition-colors duration-150"
                />
                {!["DF", "SE", "AL", "RN", "PB", "ES"].includes(st.uf) && (
                  <text
                    x={st.cx}
                    y={st.cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className={cn(
                      "pointer-events-none font-mono text-[8.5px] font-bold",
                      isSelected || (hasEvents && (stat?.total ?? 0) / maxRegionTotal >= 0.65)
                        ? "fill-white"
                        : "fill-slate-600/80"
                    )}
                  >
                    {st.uf}
                  </text>
                )}
              </g>
            );
          })}

          {/* Pins interativos das cidades reais */}
          {cities.map((point) => {
            const { x, y } = projectBrazil(point.latitude, point.longitude);
            const radius = 4.5 + (point.total / maxCityTotal) * 7.5;
            const isSelected = selectedRegion === point.region;
            const isHovered =
              hoveredCity?.city === point.city &&
              hoveredCity?.region === point.region;

            return (
              <g
                key={`${point.city}-${point.region}`}
                className="cursor-pointer"
                onMouseEnter={() => {
                  setHoveredCity(point);
                  setHoveredUf(point.region);
                }}
                onMouseLeave={() => setHoveredUf(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRegion(isSelected ? null : point.region);
                }}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={radius + 6}
                  fill="#1d4ed8"
                  fillOpacity={isHovered || isSelected ? 0.28 : 0.14}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={radius}
                  fill="#0f172a"
                  stroke="#ffffff"
                  strokeWidth="1.8"
                />
              </g>
            );
          })}
        </svg>

        {/* Cartão de detalhes do Estado (IBGE) ou Cidade */}
        {activeUfInfo ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-white/95 px-3.5 py-2 text-xs shadow-xs">
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              <span className="font-semibold text-foreground">
                {activeUfInfo.name} ({activeUfInfo.uf})
              </span>
              <Badge variant={activeUfInfo.total > 0 ? "default" : "secondary"}>
                {activeUfInfo.total} evento{activeUfInfo.total === 1 ? "" : "s"}
              </Badge>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span>{activeUfInfo.accesses} acessos</span>
              <span>{activeUfInfo.searches} pesquisas</span>
            </div>
          </div>
        ) : hoveredCity ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/80 bg-white/95 px-3.5 py-2 text-xs shadow-xs">
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              <span className="font-semibold text-foreground">
                {hoveredCity.city} — {hoveredCity.region}
              </span>
              <Badge variant="default">{hoveredCity.total} eventos</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span>{hoveredCity.accesses} acessos</span>
              <span>{hoveredCity.searches} pesquisas</span>
              {hoveredCity.topTerm !== "—" && (
                <span>
                  Termo: <strong className="text-foreground">{hoveredCity.topTerm}</strong>
                </span>
              )}
              <span className="font-mono">{hoveredCity.lastIp}</span>
            </div>
          </div>
        ) : (
          <div className="mt-2 rounded-lg border border-dashed border-border bg-zinc-50/70 px-3.5 py-2 text-center text-[11px] text-muted-foreground">
            Passe o mouse ou clique em qualquer um dos 27 estados do mapa IBGE para inspecionar e filtrar.
          </div>
        )}
      </div>
    </div>
  );
}
