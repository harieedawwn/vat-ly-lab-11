import type { LabId } from '../types/lab.types';

interface LabPreviewSvgProps {
  labId: LabId;
  className?: string;
}

export function LabPreviewSvg({
  labId,
  className = 'w-full h-full',
}: LabPreviewSvgProps) {
  switch (labId) {
    case 'oscillation':
      return (
        <svg viewBox="0 0 320 176" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="osc-metal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#eef3f8" />
              <stop offset="50%" stopColor="#cfdbe6" />
              <stop offset="100%" stopColor="#9fb0c2" />
            </linearGradient>
            <radialGradient id="osc-bob-blue" cx="32%" cy="28%" r="68%">
              <stop offset="0%" stopColor="#a5d8ff" />
              <stop offset="45%" stopColor="#1c7ed6" />
              <stop offset="100%" stopColor="#0f4478" />
            </radialGradient>
            <radialGradient id="osc-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(15,25,40,0.26)" />
              <stop offset="100%" stopColor="rgba(15,25,40,0)" />
            </radialGradient>
          </defs>

          {/* Reference equilibrium hairline */}
          <line x1="16" y1="92" x2="304" y2="92" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="3 3" />

          {/* Reference Circle */}
          <circle cx="68" cy="92" r="42" stroke="#94a3b8" strokeWidth="1.25" />
          <line x1="68" y1="44" x2="68" y2="140" stroke="#e2ebf3" strokeWidth="1" />
          <line x1="20" y1="92" x2="116" y2="92" stroke="#e2ebf3" strokeWidth="1" />
          <line x1="68" y1="92" x2="38" y2="62" stroke="#1c7ed6" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="38" y1="62" x2="156" y2="62" stroke="#1c7ed6" strokeWidth="1.1" strokeDasharray="3 3" />
          {/* 3D phase sphere on reference circle */}
          <circle cx="40" cy="64" r="7" fill="url(#osc-shadow)" />
          <circle cx="38" cy="62" r="5" fill="url(#osc-bob-blue)" stroke="#0f4478" strokeWidth="0.8" />
          <circle cx="36.3" cy="60.2" r="1.4" fill="rgba(255,255,255,0.88)" />

          {/* Brushed-metal ceiling mount clamp */}
          <rect x="134" y="14" width="44" height="10" rx="2.5" fill="url(#osc-metal)" stroke="#475569" strokeWidth="1.25" />
          <circle cx="140" cy="19" r="1.6" fill="#64748b" />
          <circle cx="172" cy="19" r="1.6" fill="#64748b" />

          {/* 3D metallic helical coil spring (3-layer shaded tube) */}
          <g strokeLinejoin="round" strokeLinecap="round">
            <path d="M156 24 L156 30 L147 34 L165 40 L147 46 L165 52 L156 56 L156 62" stroke="#334155" strokeWidth="4.6" />
            <path d="M156 24 L156 30 L147 34 L165 40 L147 46 L165 52 L156 56 L156 62" stroke="#94a3b8" strokeWidth="2.8" />
            <path d="M156 23.2 L156 29.2 L147 33.2 L165 39.2 L147 45.2 L165 51.2 L156 55.2 L156 61.2" stroke="rgba(255,255,255,0.7)" strokeWidth="1" />
          </g>

          {/* 3D shaded sphere mass */}
          <circle cx="160" cy="79" r="18" fill="url(#osc-shadow)" />
          <circle cx="156" cy="74" r="13.5" fill="url(#osc-bob-blue)" stroke="#0c3a66" strokeWidth="1.1" />
          <circle cx="151.2" cy="68.8" r="3" fill="rgba(255,255,255,0.88)" />

          {/* Velocity vector arrow */}
          <line x1="156" y1="88" x2="156" y2="114" stroke="#d92d20" strokeWidth="2" strokeLinecap="round" />
          <path d="M152 108 L156 116 L160 108" fill="#d92d20" />

          {/* Real-time sine trace */}
          <line x1="194" y1="36" x2="194" y2="148" stroke="#94a3b8" strokeWidth="1" />
          <path
            d="M194 74 C204 52, 214 52, 224 76 C234 100, 244 134, 256 134 C268 134, 276 92, 286 68 C293 52, 299 50, 304 56"
            stroke="#1c7ed6"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="194" cy="74" r="4.2" fill="url(#osc-bob-blue)" stroke="#0f4478" strokeWidth="0.8" />
        </svg>
      );

    case 'mechanical-waves':
      return (
        <svg viewBox="0 0 320 176" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="wav-post" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <radialGradient id="wav-bead-blue" cx="32%" cy="28%" r="68%">
              <stop offset="0%" stopColor="#a5d8ff" />
              <stop offset="48%" stopColor="#1c7ed6" />
              <stop offset="100%" stopColor="#104274" />
            </radialGradient>
            <radialGradient id="wav-bead-orange" cx="32%" cy="28%" r="68%">
              <stop offset="0%" stopColor="#ffd8a8" />
              <stop offset="48%" stopColor="#e8590c" />
              <stop offset="100%" stopColor="#8a2c05" />
            </radialGradient>
            <radialGradient id="wav-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(15,25,40,0.24)" />
              <stop offset="100%" stopColor="rgba(15,25,40,0)" />
            </radialGradient>
          </defs>

          {/* Equilibrium axis */}
          <line x1="28" y1="88" x2="292" y2="88" stroke="#cbd5e1" strokeWidth="1.2" strokeDasharray="4 3" />

          {/* Ghost reflected envelope */}
          <path
            d="M28 88 Q72 146 116 88 Q160 30 204 88 Q248 146 292 88"
            stroke="#d92d20"
            strokeOpacity="0.45"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />

          {/* 3-layer shaded vibrating rope */}
          <g strokeLinecap="round" strokeLinejoin="round">
            <path d="M28 88 Q72 30 116 88 Q160 146 204 88 Q248 30 292 88" stroke="#18497a" strokeWidth="6" />
            <path d="M28 88 Q72 30 116 88 Q160 146 204 88 Q248 30 292 88" stroke="#1c7ed6" strokeWidth="3.8" />
            <path d="M28 86.8 Q72 28.8 116 86.8 Q160 144.8 204 86.8 Q248 28.8 292 86.8" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
          </g>

          {/* Vertical guide lines on antinodes */}
          <line x1="72" y1="54" x2="72" y2="116" stroke="#94a3b8" strokeWidth="1" strokeDasharray="2 2" />
          <line x1="160" y1="60" x2="160" y2="122" stroke="#94a3b8" strokeWidth="1" strokeDasharray="2 2" />

          {/* Metallic fixed end clamps */}
          <rect x="20" y="54" width="10" height="68" rx="2" fill="url(#wav-post)" stroke="#334155" strokeWidth="1.2" />
          <rect x="290" y="54" width="10" height="68" rx="2" fill="url(#wav-post)" stroke="#334155" strokeWidth="1.2" />

          {/* 3D shaded cork/particle beads along wave */}
          {[
            { cx: 72, cy: 59, orange: true },
            { cx: 116, cy: 88, orange: false },
            { cx: 160, cy: 117, orange: false },
            { cx: 204, cy: 88, orange: false },
            { cx: 248, cy: 59, orange: false },
          ].map((b) => (
            <g key={b.cx}>
              <circle cx={b.cx + 2} cy={b.cy + 3} r="8.5" fill="url(#wav-shadow)" />
              <circle
                cx={b.cx}
                cy={b.cy}
                r={b.orange ? 7 : 5.2}
                fill={b.orange ? 'url(#wav-bead-orange)' : 'url(#wav-bead-blue)'}
                stroke={b.orange ? '#7a2504' : '#0f3d6b'}
                strokeWidth="0.9"
              />
              <circle
                cx={b.cx - (b.orange ? 2.4 : 1.7)}
                cy={b.cy - (b.orange ? 2.4 : 1.7)}
                r={b.orange ? 1.8 : 1.3}
                fill="rgba(255,255,255,0.86)"
              />
            </g>
          ))}
        </svg>
      );

    case 'acoustics':
      return (
        <svg viewBox="0 0 320 176" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="ac-bezel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#eef3f8" />
              <stop offset="50%" stopColor="#d5dfe9" />
              <stop offset="100%" stopColor="#b2c2d4" />
            </linearGradient>
            <linearGradient id="ac-fork" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>

          {/* Drop shadow + Brushed-metal oscilloscope housing */}
          <rect x="86" y="26" width="212" height="128" rx="8" fill="rgba(15,25,40,0.14)" />
          <rect x="83" y="22" width="212" height="128" rx="7" fill="url(#ac-bezel)" stroke="#475569" strokeWidth="1.5" />
          <line x1="90" y1="23.5" x2="288" y2="23.5" stroke="rgba(255,255,255,0.78)" strokeWidth="1" />

          {/* Corner screws + Status LED */}
          {[[90, 29], [288, 29], [90, 143], [288, 143]].map(([sx, sy]) => (
            <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r="2" fill="#64748b" />
          ))}
          <circle cx="277" cy="36" r="3.2" fill="#16a34a" />
          <circle cx="276" cy="35" r="1" fill="rgba(255,255,255,0.8)" />

          {/* Dark CRT screen bezel */}
          <rect x="96" y="34" width="166" height="104" rx="4" fill="#0f1f1c" stroke="#1e293b" strokeWidth="1.5" />
          {[129, 162, 195, 228].map((x) => (
            <line key={x} x1={x} y1="34" x2={x} y2="138" stroke="#1e3d35" strokeWidth="1" />
          ))}
          {[60, 86, 112].map((y) => (
            <line key={y} x1="96" y1={y} x2="262" y2={y} stroke="#1e3d35" strokeWidth="1" />
          ))}
          <line x1="96" y1="86" x2="262" y2="86" stroke="#2c594e" strokeWidth="1" />

          {/* Crisp green oscilloscope sine trace */}
          <path
            d="M96 86 C106 48, 114 48, 124 86 C134 124, 142 124, 152 86 C162 48, 170 48, 180 86 C190 124, 198 124, 208 86 C218 48, 226 48, 236 86 C244 114, 252 114, 262 86"
            stroke="#34d399"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Rotary control knobs on right bezel */}
          {[68, 96, 122].map((ky) => (
            <g key={ky}>
              <circle cx="278" cy={ky} r="7.5" fill="#475569" stroke="#1e293b" strokeWidth="1" />
              <circle cx="278" cy={ky} r="5.5" fill="#cbd5e1" />
              <line x1="278" y1={ky} x2="281" y2={ky - 3.5} stroke="#1e293b" strokeWidth="1.5" strokeLinecap="round" />
            </g>
          ))}

          {/* Metallic tuning fork on left */}
          <path
            d="M36 42 L36 82 C36 96, 56 96, 56 82 L56 42"
            stroke="#334155"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d="M36 42 L36 82 C36 96, 56 96, 56 82 L56 42"
            stroke="url(#ac-fork)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line x1="46" y1="92" x2="46" y2="132" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
          <line x1="46" y1="92" x2="46" y2="132" stroke="#cbd5e1" strokeWidth="3.2" strokeLinecap="round" />
          {/* Acoustic vibration arcs */}
          <path d="M26 52 Q21 62 26 72" stroke="#1c7ed6" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M66 52 Q71 62 66 72" stroke="#1c7ed6" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'interference':
      return (
        <svg viewBox="0 0 320 176" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="int-water" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1d5b8c" />
              <stop offset="50%" stopColor="#123f69" />
              <stop offset="100%" stopColor="#0c2a4a" />
            </linearGradient>
            <radialGradient id="int-src" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#b45309" />
            </radialGradient>
            <clipPath id="int-tank-clip">
              <rect x="24" y="24" width="186" height="128" rx="4" />
            </clipPath>
          </defs>

          {/* Ripple Tank Basin */}
          <rect x="26" y="27" width="186" height="128" rx="4" fill="rgba(15,25,40,0.14)" />
          <rect x="24" y="24" width="186" height="128" rx="4" fill="url(#int-water)" stroke="#1e293b" strokeWidth="1.5" />

          {/* Shimmering concentric Fresnel-styled interference rings */}
          <g clipPath="url(#int-tank-clip)">
            {[16, 32, 48, 64, 80, 96, 112].map((r) => (
              <g key={r}>
                <circle cx="76" cy="64" r={r} stroke="rgba(224,242,254,0.52)" strokeWidth="2.2" />
                <circle cx="76" cy="112" r={r} stroke="rgba(224,242,254,0.52)" strokeWidth="2.2" />
              </g>
            ))}
            {/* Constructive central hyperbola axis */}
            <line x1="76" y1="88" x2="210" y2="88" stroke="#f87171" strokeWidth="1.5" strokeDasharray="4 3" />
            {/* Dual 3D emitter pins S1, S2 */}
            <circle cx="76" cy="64" r="5" fill="url(#int-src)" stroke="#451a03" strokeWidth="1" />
            <circle cx="76" cy="112" r="5" fill="url(#int-src)" stroke="#451a03" strokeWidth="1" />
          </g>

          {/* Magnified Young Screen Strip on right */}
          <rect x="228" y="24" width="66" height="128" rx="3" fill="#0c0e12" stroke="#1e293b" strokeWidth="1.5" />
          {[34, 52, 70, 88, 106, 124, 142].map((y, idx) => {
            const dist = Math.abs(idx - 3);
            const opacity = Math.max(0.22, 1 - dist * 0.24);
            const h = idx === 3 ? 11 : 8;
            return (
              <rect
                key={y}
                x="232"
                y={y - h / 2}
                width="58"
                height={h}
                rx="1"
                fill={idx === 3 ? '#facc15' : '#eab308'}
                fillOpacity={opacity}
              />
            );
          })}
          <line x1="210" y1="88" x2="228" y2="88" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="2 2" />
        </svg>
      );

    case 'electric-field':
      return (
        <svg viewBox="0 0 320 176" className={className} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id="ef-pos" cx="32%" cy="28%" r="68%">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="45%" stopColor="#d92d20" />
              <stop offset="100%" stopColor="#7a1510" />
            </radialGradient>
            <radialGradient id="ef-neg" cx="32%" cy="28%" r="68%">
              <stop offset="0%" stopColor="#a5d8ff" />
              <stop offset="45%" stopColor="#1c7ed6" />
              <stop offset="100%" stopColor="#0e3c6b" />
            </radialGradient>
            <radialGradient id="ef-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(15,25,40,0.28)" />
              <stop offset="100%" stopColor="rgba(15,25,40,0)" />
            </radialGradient>
          </defs>

          {/* Dipole RK4-style electric field lines */}
          <line x1="94" y1="88" x2="226" y2="88" stroke="#1c7ed6" strokeWidth="1.6" />
          <path d="M94 88 C120 40, 200 40, 226 88" stroke="#1c7ed6" strokeWidth="1.5" />
          <path d="M94 88 C120 136, 200 136, 226 88" stroke="#1c7ed6" strokeWidth="1.5" />
          <path d="M94 88 C108 16, 212 16, 226 88" stroke="#1c7ed6" strokeWidth="1.25" strokeOpacity="0.72" />
          <path d="M94 88 C108 160, 212 160, 226 88" stroke="#1c7ed6" strokeWidth="1.25" strokeOpacity="0.72" />
          <path d="M94 88 L38 42" stroke="#1c7ed6" strokeWidth="1.2" strokeOpacity="0.6" />
          <path d="M94 88 L38 134" stroke="#1c7ed6" strokeWidth="1.2" strokeOpacity="0.6" />
          <path d="M226 88 L282 42" stroke="#1c7ed6" strokeWidth="1.2" strokeOpacity="0.6" />
          <path d="M226 88 L282 134" stroke="#1c7ed6" strokeWidth="1.2" strokeOpacity="0.6" />

          {/* Crisp arrowheads */}
          {[88, 52, 124].map((ay) => (
            <path key={ay} d={`M156 ${ay - 3.5} L164 ${ay} L156 ${ay + 3.5} Z`} fill="#1c7ed6" />
          ))}

          {/* 3D Positive Charge (+q) */}
          <circle cx="98" cy="93" r="20" fill="url(#ef-shadow)" />
          <circle cx="94" cy="88" r="16" fill="url(#ef-pos)" stroke="#6e110c" strokeWidth="1.1" />
          <circle cx="88.5" cy="82" r="3.4" fill="rgba(255,255,255,0.82)" />
          <line x1="88" y1="88" x2="100" y2="88" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="94" y1="82" x2="94" y2="94" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />

          {/* 3D Negative Charge (-q) */}
          <circle cx="230" cy="93" r="20" fill="url(#ef-shadow)" />
          <circle cx="226" cy="88" r="16" fill="url(#ef-neg)" stroke="#0c345e" strokeWidth="1.1" />
          <circle cx="220.5" cy="82" r="3.4" fill="rgba(255,255,255,0.82)" />
          <line x1="220" y1="88" x2="232" y2="88" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />

          {/* Amber field sensor crosshair */}
          <circle cx="160" cy="52" r="5" fill="#f8fafc" stroke="#d97706" strokeWidth="1.8" />
          <circle cx="160" cy="52" r="1.8" fill="#d97706" />
        </svg>
      );

    case 'circuits':
      return (
        <svg viewBox="0 0 320 176" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cir-bat" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="45%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
            <linearGradient id="cir-body" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="40%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <radialGradient id="cir-bulb" cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="55%" stopColor="#fde047" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.22" />
            </radialGradient>
            <radialGradient id="cir-e" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#a5d8ff" />
              <stop offset="55%" stopColor="#1c7ed6" />
              <stop offset="100%" stopColor="#0f3d6b" />
            </radialGradient>
          </defs>

          {/* 3-layer shaded copper/steel circuit wire loop */}
          <g strokeLinejoin="round">
            <path d="M68 44 L252 44 L252 132 L68 132 Z" stroke="#1e293b" strokeWidth="4.4" />
            <path d="M68 44 L252 44 L252 132 L68 132 Z" stroke="#64748b" strokeWidth="2.4" />
          </g>

          {/* Physical cylindrical battery cell on left branch */}
          <rect x="61" y="59" width="14" height="6" rx="1.5" fill="#94a3b8" stroke="#334155" strokeWidth="1" />
          <rect x="54" y="65" width="28" height="17" rx="2" fill="url(#cir-bat)" stroke="#451a03" strokeWidth="1.2" />
          <rect x="54" y="82" width="28" height="32" rx="2" fill="url(#cir-body)" stroke="#0f172a" strokeWidth="1.2" />
          <line x1="64" y1="73.5" x2="72" y2="73.5" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="68" y1="69.5" x2="68" y2="77.5" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />

          {/* Physical incandescent bulb on top branch */}
          <circle cx="160" cy="44" r="20" fill="url(#cir-bulb)" stroke="#334155" strokeWidth="1.6" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={160 + Math.cos(rad) * 23}
                y1={44 + Math.sin(rad) * 23}
                x2={160 + Math.cos(rad) * 29}
                y2={44 + Math.sin(rad) * 29}
                stroke="#d97706"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            );
          })}
          <path
            d="M140 44 L149 44 L153 37 L157 51 L161 37 L165 51 L169 44 L180 44"
            stroke="#b45309"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Brushed digital Ammeter on right branch */}
          <circle cx="252" cy="88" r="15" fill="#f8fafc" stroke="#16794b" strokeWidth="2.2" />
          <text
            x="252"
            y="92.5"
            textAnchor="middle"
            fill="#16794b"
            fontSize="13"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            A
          </text>

          {/* Parallel Voltmeter below bulb */}
          <path d="M114 44 L114 96 L206 96 L206 44" stroke="#94a3b8" strokeWidth="1.4" />
          <circle cx="160" cy="96" r="14" fill="#f8fafc" stroke="#1c7ed6" strokeWidth="2.2" />
          <text
            x="160"
            y="100.5"
            textAnchor="middle"
            fill="#1c7ed6"
            fontSize="12.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            V
          </text>

          {/* 3D drifting electron spheres along bottom wire */}
          {[110, 144, 178, 212].map((ex) => (
            <circle key={ex} cx={ex} cy="132" r="4" fill="url(#cir-e)" stroke="#0f3d6b" strokeWidth="0.7" />
          ))}
        </svg>
      );
  }
}
