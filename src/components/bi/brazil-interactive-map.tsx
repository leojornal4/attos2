"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Globe2,
  LocateFixed,
  MapPin,
  Maximize2,
  Minus,
  Move,
  Plus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
const MIN_ZOOM = 1;
const MAX_ZOOM = 9;

function isInsideBrazilBounds(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return (
    lat >= MIN_LAT - 1.5 &&
    lat <= MAX_LAT + 1.5 &&
    lng >= MIN_LNG - 1.5 &&
    lng <= MAX_LNG + 1.5
  );
}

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

function computeBoundsAndCentroid(geometry: GeoJsonFeature["geometry"]): {
  cx: number;
  cy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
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
  if (largestRing.length === 0) {
    return { cx: 280, cy: 270, minX: 240, maxX: 320, minY: 230, maxY: 310 };
  }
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
  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    minX,
    maxX,
    minY,
    maxY,
  };
}

interface StatePathShape {
  uf: string;
  name: string;
  d: string;
  cx: number;
  cy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface ViewState {
  zoom: number;
  tx: number;
  ty: number;
}

function clampView(zoom: number, tx: number, ty: number): ViewState {
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  if (z <= 1.001) {
    return { zoom: 1, tx: 0, ty: 0 };
  }
  const minTx = VIEW_W * (1 - z) - 40;
  const maxTx = 40;
  const minTy = VIEW_H * (1 - z) - 40;
  const maxTy = 40;
  return {
    zoom: z,
    tx: Math.min(maxTx, Math.max(minTx, tx)),
    ty: Math.min(maxTy, Math.max(minTy, ty)),
  };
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

  // Estado de câmera dinâmica (zoom + pan)
  const [view, setView] = useState<ViewState>({ zoom: 1, tx: 0, ty: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [smoothTransition, setSmoothTransition] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startTx: number;
    startTy: number;
  }>({
    active: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    startTx: 0,
    startTy: 0,
  });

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
          const bounds = computeBoundsAndCentroid(f.geometry);
          parsed.push({
            uf: meta.uf,
            name: meta.name,
            d,
            ...bounds,
          });
        }
        setStateShapes(parsed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Separa cidades no Brasil vs acessos internacionais (evita ponto preso fora do mapa)
  const { brazilCities, internationalCities } = useMemo(() => {
    const br: MapCityPoint[] = [];
    const intl: MapCityPoint[] = [];
    for (const c of cities) {
      if (isInsideBrazilBounds(c.latitude, c.longitude)) {
        br.push(c);
      } else {
        intl.push(c);
      }
    }
    return { brazilCities: br, internationalCities: intl };
  }, [cities]);

  // Foco suave em um ponto (cx, cy) com nível de zoom desejado
  const focusPoint = useCallback((cx: number, cy: number, targetZoom: number) => {
    setSmoothTransition(true);
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetZoom));
    const tx = VIEW_W / 2 - cx * z;
    const ty = VIEW_H / 2 - cy * z;
    setView(clampView(z, tx, ty));
  }, []);

  // Foco suave no bounding box de um estado específico
  const focusState = useCallback(
    (uf: string) => {
      const shape = stateShapes.find((s) => s.uf === uf);
      if (!shape) return;
      const bw = Math.max(24, shape.maxX - shape.minX);
      const bh = Math.max(24, shape.maxY - shape.minY);
      const fitZoom = Math.min(
        MAX_ZOOM,
        Math.max(1.8, Math.min((VIEW_W * 0.62) / bw, (VIEW_H * 0.62) / bh))
      );
      focusPoint(shape.cx, shape.cy, fitZoom);
    },
    [stateShapes, focusPoint]
  );

  const resetView = useCallback(() => {
    setSmoothTransition(true);
    setView({ zoom: 1, tx: 0, ty: 0 });
  }, []);

  const focusSudeste = useCallback(() => {
    const pt = projectBrazil(-21.2, -44.2);
    focusPoint(pt.x, pt.y, 2.9);
  }, [focusPoint]);

  const zoomBy = useCallback((factor: number) => {
    setSmoothTransition(true);
    setView((prev) => {
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev.zoom * factor));
      const ratio = nextZoom / prev.zoom;
      const cx = VIEW_W / 2;
      const cy = VIEW_H / 2;
      const nextTx = cx - (cx - prev.tx) * ratio;
      const nextTy = cy - (cy - prev.ty) * ratio;
      return clampView(nextZoom, nextTx, nextTy);
    });
  }, []);

  // Quando o usuário seleciona um estado externamente (ou desmarca), acompanha a câmera
  useEffect(() => {
    if (!selectedRegion) return;
    if (stateShapes.some((s) => s.uf === selectedRegion)) {
      focusState(selectedRegion);
    }
  }, [selectedRegion, stateShapes, focusState]);

  // Zoom com roda do mouse focado exatamente na posição do cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      // Converte cursor da tela para coordenadas do viewBox (0..VIEW_W, 0..VIEW_H)
      const scaleX = VIEW_W / rect.width;
      const scaleY = VIEW_H / rect.height;
      const cursorX = (e.clientX - rect.left) * scaleX;
      const cursorY = (e.clientY - rect.top) * scaleY;

      const factor = e.deltaY < 0 ? 1.22 : 1 / 1.22;
      setSmoothTransition(false);
      setView((prev) => {
        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev.zoom * factor));
        const ratio = nextZoom / prev.zoom;
        const nextTx = cursorX - (cursorX - prev.tx) * ratio;
        const nextTy = cursorY - (cursorY - prev.ty) * ratio;
        return clampView(nextZoom, nextTx, nextTy);
      });
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  // Arrastar (pan) com pointer events
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTx: view.tx,
      startTy: view.ty,
    };
    setSmoothTransition(false);
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dxScreen = e.clientX - dragRef.current.startClientX;
    const dyScreen = e.clientY - dragRef.current.startClientY;
    if (Math.abs(dxScreen) > 4 || Math.abs(dyScreen) > 4) {
      dragRef.current.moved = true;
    }
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxSvg = dxScreen * (VIEW_W / rect.width);
    const dySvg = dyScreen * (VIEW_H / rect.height);
    setView((prev) =>
      clampView(
        prev.zoom,
        dragRef.current.startTx + dxSvg,
        dragRef.current.startTy + dySvg
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignora se já solto
    }
  };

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

  const getStateFill = (
    uf: string,
    isSelected: boolean,
    isHovered: boolean
  ): string => {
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

  // Escalas dinâmicas para manter bordas, rótulos e pins nítidos em qualquer zoom
  const zoomPow = Math.pow(view.zoom, 0.65);
  const invZoom = 1 / Math.sqrt(view.zoom);
  const ufFontSize = Math.max(2.6, 8.5 / zoomPow);
  const cityLabelSize = Math.max(3, 9.5 / zoomPow);

  return (
    <div className="relative flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-border/80 bg-gradient-to-b from-slate-50/90 to-white p-3">
        {/* Cabeçalho do mapa + legenda */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">
              Base Oficial: <strong className="text-foreground">IBGE (27 UFs)</strong>
            </span>
            <span className="hidden text-border sm:inline">•</span>
            <span className="hidden items-center gap-1 sm:inline-flex">
              <Move className="h-3 w-3" />
              Role para zoom · Arraste para mover
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs border border-slate-300 bg-slate-100" />
            <span>0</span>
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-200" />
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-400" />
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-600" />
            <span>+ acessos</span>
          </div>
        </div>

        {/* Área interativa com zoom e pan */}
        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-lg border border-slate-200/80 bg-[radial-gradient(circle_at_center,_#ffffff_0%,_#f8fafc_100%)]"
        >
          {/* Atalhos rápidos de enquadramento (canto superior esquerdo) */}
          <div className="absolute left-2.5 top-2.5 z-10 flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-white/90 p-1 shadow-xs backdrop-blur-xs">
            <button
              type="button"
              onClick={() => {
                onSelectRegion(null);
                resetView();
              }}
              className={cn(
                "rounded-md px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                view.zoom <= 1.05 && !selectedRegion
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              Brasil
            </button>
            <button
              type="button"
              onClick={focusSudeste}
              className="rounded-md px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Sudeste
            </button>
            <button
              type="button"
              onClick={() => focusState("RJ")}
              className={cn(
                "rounded-md px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                selectedRegion === "RJ"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              RJ
            </button>
          </div>

          {/* Controles de zoom (canto superior direito) */}
          <div className="absolute right-2.5 top-2.5 z-10 flex flex-col items-center gap-1 rounded-lg border border-border/80 bg-white/95 p-1 shadow-sm backdrop-blur-xs">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => zoomBy(1.4)}
              disabled={view.zoom >= MAX_ZOOM - 0.05}
              title="Aproximar (Zoom +)"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <span className="select-none px-1 font-mono text-[10px] font-semibold text-muted-foreground">
              {Math.round(view.zoom * 100)}%
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => zoomBy(1 / 1.4)}
              disabled={view.zoom <= MIN_ZOOM + 0.01}
              title="Afastar (Zoom -)"
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <div className="my-0.5 h-px w-5 bg-border" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={resetView}
              disabled={view.zoom <= MIN_ZOOM + 0.01 && view.tx === 0 && view.ty === 0}
              title="Resetar visualização (100%)"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Button>
          </div>

          <svg
            ref={svgRef}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={(e) => {
              const svg = svgRef.current;
              if (!svg) return;
              const rect = svg.getBoundingClientRect();
              const x = ((e.clientX - rect.left) * (VIEW_W / rect.width) - view.tx) / view.zoom;
              const y = ((e.clientY - rect.top) * (VIEW_H / rect.height) - view.ty) / view.zoom;
              focusPoint(x, y, Math.min(MAX_ZOOM, view.zoom * 1.8));
            }}
            className={cn(
              "mx-auto block h-[350px] w-full touch-none select-none sm:h-[400px]",
              isDragging ? "cursor-grabbing" : "cursor-grab"
            )}
            role="img"
            aria-label="Mapa dinâmico oficial do IBGE com zoom e pan das 27 UFs"
          >
            <g
              transform={`translate(${view.tx.toFixed(2)}, ${view.ty.toFixed(2)}) scale(${view.zoom.toFixed(4)})`}
              style={{
                transition: smoothTransition
                  ? "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)"
                  : "none",
              }}
            >
              {/* Polígonos oficiais das 27 UFs do IBGE */}
              {stateShapes.map((st) => {
                const isSelected = selectedRegion === st.uf;
                const isHovered = hoveredUf === st.uf;
                const stat = regionStatsMap.get(st.uf);
                const hasEvents = Boolean(stat && stat.total > 0);
                const isSmallState = ["DF", "SE", "AL", "RN", "PB", "ES"].includes(
                  st.uf
                );
                const showLabel = !isSmallState || view.zoom >= 1.85;

                return (
                  <g
                    key={st.uf}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredUf(st.uf)}
                    onMouseLeave={() => setHoveredUf(null)}
                    onClick={() => {
                      if (dragRef.current.moved) return;
                      if (isSelected) {
                        onSelectRegion(null);
                        resetView();
                      } else {
                        onSelectRegion(st.uf);
                        focusState(st.uf);
                      }
                    }}
                  >
                    <path
                      d={st.d}
                      fill={getStateFill(st.uf, isSelected, isHovered)}
                      stroke={isSelected ? "#ffffff" : "#94a3b8"}
                      strokeWidth={(isSelected ? 1.8 : 0.85) * invZoom}
                      strokeLinejoin="round"
                      className="transition-colors duration-150"
                    />
                    {showLabel && (
                      <text
                        x={st.cx}
                        y={st.cy}
                        textAnchor="middle"
                        dominantBaseline="central"
                        style={{ fontSize: `${ufFontSize.toFixed(2)}px` }}
                        className={cn(
                          "pointer-events-none font-mono font-bold",
                          isSelected ||
                            (hasEvents &&
                              (stat?.total ?? 0) / maxRegionTotal >= 0.65)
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

              {/* Pins interativos das cidades reais no Brasil */}
              {brazilCities.map((point) => {
                const { x, y } = projectBrazil(point.latitude, point.longitude);
                const baseRadius = 4.2 + (point.total / maxCityTotal) * 6.5;
                const radius = baseRadius / zoomPow;
                const haloRadius = (baseRadius + 5.5) / zoomPow;
                const isSelected = selectedRegion === point.region;
                const isHovered =
                  hoveredCity?.city === point.city &&
                  hoveredCity?.region === point.region;
                const showCityLabel = view.zoom >= 1.9 || isHovered;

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
                      if (dragRef.current.moved) return;
                      setHoveredCity(point);
                      if (view.zoom < 3.5) {
                        focusPoint(x, y, Math.max(4, view.zoom * 1.6));
                      }
                      onSelectRegion(isSelected ? null : point.region);
                    }}
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r={haloRadius}
                      fill="#2563eb"
                      fillOpacity={isHovered || isSelected ? 0.32 : 0.16}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={radius}
                      fill="#0f172a"
                      stroke="#ffffff"
                      strokeWidth={1.6 / zoomPow}
                    />
                    {showCityLabel && (
                      <g className="pointer-events-none">
                        <text
                          x={x + radius + 3 / zoomPow}
                          y={y + 0.5 / zoomPow}
                          dominantBaseline="central"
                          style={{ fontSize: `${cityLabelSize.toFixed(2)}px` }}
                          className="fill-slate-900 font-semibold"
                          stroke="#ffffff"
                          strokeWidth={2.4 / zoomPow}
                          paintOrder="stroke"
                        >
                          {point.city} ({point.total})
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Acessos internacionais / fora do Brasil (evita ponto preso fora do mapa) */}
        {internationalCities.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-border/70 bg-slate-50/90 px-3 py-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 font-medium text-muted-foreground">
              <Globe2 className="h-3.5 w-3.5 text-blue-600" />
              Fora do Brasil:
            </span>
            {internationalCities.map((pt) => {
              const active =
                hoveredCity?.city === pt.city && hoveredCity?.region === pt.region;
              return (
                <button
                  key={`${pt.city}-${pt.region}`}
                  type="button"
                  onClick={() => {
                    setHoveredCity(pt);
                    setHoveredUf(null);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-white text-foreground hover:bg-muted"
                  )}
                >
                  <span>
                    {pt.city}
                    {pt.region && pt.region !== "—" ? ` (${pt.region})` : ""}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    · {pt.total}
                  </span>
                </button>
              );
            })}
          </div>
        )}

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
              <button
                type="button"
                onClick={() => focusState(activeUfInfo.uf)}
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                <LocateFixed className="h-3 w-3" />
                Aproximar
              </button>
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
                  Termo:{" "}
                  <strong className="text-foreground">{hoveredCity.topTerm}</strong>
                </span>
              )}
              <span className="font-mono">{hoveredCity.lastIp}</span>
            </div>
          </div>
        ) : (
          <div className="mt-2 rounded-lg border border-dashed border-border bg-zinc-50/70 px-3.5 py-2 text-center text-[11px] text-muted-foreground">
            Role o mouse para dar zoom, arraste para navegar ou clique em qualquer estado do mapa IBGE.
          </div>
        )}
      </div>
    </div>
  );
}
