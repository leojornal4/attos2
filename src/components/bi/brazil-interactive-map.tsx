"use client";

import { useState } from "react";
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

interface BrazilInteractiveMapProps {
  cities: MapCityPoint[];
  selectedRegion: string | null;
  onSelectRegion: (uf: string | null) => void;
}

// Projeção equiretangular ajustada aos limites geográficos do Brasil
// Lat: +5.3 (Norte) a -33.8 (Sul) | Lng: -74.0 (Oeste) a -34.5 (Leste)
function projectBrazil(lat: number, lng: number): { x: number; y: number } {
  const minLng = -74.5;
  const maxLng = -34.0;
  const maxLat = 5.8;
  const minLat = -34.2;

  const clampedLng = Math.min(maxLng, Math.max(minLng, lng));
  const clampedLat = Math.min(maxLat, Math.max(minLat, lat));

  const x = ((clampedLng - minLng) / (maxLng - minLng)) * 460 + 20;
  const y = ((maxLat - clampedLat) / (maxLat - minLat)) * 440 + 20;
  return { x, y };
}

// Contorno vetorial limpo e estilizado do território brasileiro
const BRAZIL_OUTLINE_PATH =
  "M 178 46 L 214 36 L 244 48 L 268 78 L 298 92 L 336 104 L 386 122 L 434 148 L 460 176 L 456 208 L 434 244 L 414 274 L 396 312 L 372 342 L 340 364 L 314 396 L 292 436 L 262 454 L 244 434 L 254 402 L 236 374 L 222 338 L 204 304 L 184 278 L 154 258 L 120 244 L 82 222 L 56 196 L 62 162 L 88 134 L 116 108 L 146 82 Z";

const STATE_ANCHORS: { uf: string; lat: number; lng: number }[] = [
  { uf: "AM", lat: -3.4, lng: -64.5 },
  { uf: "PA", lat: -4.2, lng: -52.5 },
  { uf: "MT", lat: -12.6, lng: -55.8 },
  { uf: "BA", lat: -12.5, lng: -41.7 },
  { uf: "PE", lat: -8.3, lng: -37.8 },
  { uf: "CE", lat: -5.2, lng: -39.5 },
  { uf: "DF", lat: -15.8, lng: -47.9 },
  { uf: "MG", lat: -18.5, lng: -44.5 },
  { uf: "RJ", lat: -22.5, lng: -43.2 },
  { uf: "SP", lat: -22.8, lng: -48.5 },
  { uf: "PR", lat: -24.8, lng: -51.5 },
  { uf: "RS", lat: -29.8, lng: -53.2 },
];

export function BrazilInteractiveMap({
  cities,
  selectedRegion,
  onSelectRegion,
}: BrazilInteractiveMapProps) {
  const [hoveredCity, setHoveredCity] = useState<MapCityPoint | null>(
    cities[0] ?? null
  );

  const maxTotal = Math.max(1, ...cities.map((c) => c.total));

  return (
    <div className="relative flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-xl border border-border/80 bg-gradient-to-b from-slate-50/80 to-white p-3">
        <svg
          viewBox="0 0 500 480"
          className="mx-auto h-[320px] w-full max-w-[420px] select-none sm:h-[360px]"
          role="img"
          aria-label="Mapa interativo de origem das buscas e acessos no Brasil"
        >
          {/* Grade cartográfica discreta */}
          <defs>
            <pattern
              id="biMapGrid"
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke="#e4e4e7"
                strokeWidth="0.6"
                strokeOpacity="0.6"
              />
            </pattern>
          </defs>
          <rect width="500" height="480" fill="url(#biMapGrid)" />

          {/* Silhueta do Brasil */}
          <path
            d={BRAZIL_OUTLINE_PATH}
            fill="#eff6ff"
            stroke="#bfdbfe"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Rótulos discretos de UFs de referência */}
          {STATE_ANCHORS.map((st) => {
            const pos = projectBrazil(st.lat, st.lng);
            const isSelected = selectedRegion === st.uf;
            return (
              <text
                key={st.uf}
                x={pos.x}
                y={pos.y}
                textAnchor="middle"
                className={cn(
                  "cursor-pointer font-mono text-[9px] font-semibold transition-colors",
                  isSelected ? "fill-blue-700" : "fill-slate-400/80 hover:fill-blue-600"
                )}
                onClick={() => onSelectRegion(isSelected ? null : st.uf)}
              >
                {st.uf}
              </text>
            );
          })}

          {/* Pins interativos das cidades */}
          {cities.map((point) => {
            const { x, y } = projectBrazil(point.latitude, point.longitude);
            const radius = 5 + (point.total / maxTotal) * 9;
            const isSelected = selectedRegion === point.region;
            const isHovered =
              hoveredCity?.city === point.city &&
              hoveredCity?.region === point.region;

            return (
              <g
                key={`${point.city}-${point.region}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredCity(point)}
                onClick={() =>
                  onSelectRegion(isSelected ? null : point.region)
                }
              >
                {/* Halo de calor */}
                <circle
                  cx={x}
                  cy={y}
                  r={radius + 7}
                  fill="#2563eb"
                  fillOpacity={isHovered || isSelected ? 0.24 : 0.12}
                />
                {/* Ponto principal */}
                <circle
                  cx={x}
                  cy={y}
                  r={radius}
                  fill={isSelected ? "#1e3a8a" : "#1d4ed8"}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              </g>
            );
          })}
        </svg>

        {/* Cartão flutuante com detalhes do ponto selecionado/hovered */}
        {hoveredCity && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/80 bg-white/95 px-3.5 py-2.5 text-xs shadow-xs">
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              <span className="font-semibold text-foreground">
                {hoveredCity.city} — {hoveredCity.region}
              </span>
              <Badge variant="default">{hoveredCity.total} eventos</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span>
                Buscas: <strong className="text-foreground">{hoveredCity.searches}</strong>
              </span>
              <span>
                Acessos: <strong className="text-foreground">{hoveredCity.accesses}</strong>
              </span>
              <span>
                IP: <code className="font-mono text-foreground">{hoveredCity.lastIp}</code>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Filtro rápido por UF */}
      {selectedRegion && (
        <div className="flex items-center justify-between rounded-md bg-blue-50/70 px-3 py-1.5 text-xs text-blue-800">
          <span>
            Filtrando BI pelo estado <strong>{selectedRegion}</strong>
          </span>
          <button
            type="button"
            onClick={() => onSelectRegion(null)}
            className="font-medium underline"
          >
            Ver Brasil todo
          </button>
        </div>
      )}
    </div>
  );
}
