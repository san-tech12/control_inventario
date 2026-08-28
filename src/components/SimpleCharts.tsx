import './SimpleCharts.css'

const COLORS = [
  '#2196F3',
  '#4CAF50',
  '#FF9800',
  '#F44336',
  '#9C27B0',
  '#00BCD4',
  '#795548',
]

export interface ChartSlice {
  label: string
  value: number
  color?: string
}

export function BarChart({
  title,
  items,
  unit = '',
  formatValue,
}: {
  title?: string
  items: ChartSlice[]
  unit?: string
  formatValue?: (n: number) => string
}) {
  const max = Math.max(...items.map((i) => i.value), 1)
  const fmt = formatValue ?? ((n: number) => `${Math.round(n)}${unit}`)

  return (
    <div className="chart-block">
      {title ? <h3 className="chart-title">{title}</h3> : null}
      <ul className="bar-chart">
        {items.map((item, i) => {
          const pct = Math.max(2, (item.value / max) * 100)
          const color = item.color ?? COLORS[i % COLORS.length]
          return (
            <li key={item.label}>
              <div className="bar-meta">
                <span>{item.label}</span>
                <strong>{fmt(item.value)}</strong>
              </div>
              <div className="bar-track" aria-hidden>
                <div
                  className="bar-fill"
                  style={{ width: `${pct}%`, background: color }}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function DonutChart({
  title,
  items,
  centerLabel,
  centerValue,
}: {
  title?: string
  items: ChartSlice[]
  centerLabel?: string
  centerValue?: string
}) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1
  const size = 160
  const stroke = 28
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  let offset = 0

  const arcs = items.map((item, i) => {
    const len = (item.value / total) * c
    const dash = `${len} ${c - len}`
    const color = item.color ?? COLORS[i % COLORS.length]
    const arc = {
      ...item,
      color,
      dash,
      offset,
      pct: Math.round((item.value / total) * 100),
    }
    offset += len
    return arc
  })

  return (
    <div className="chart-block">
      {title ? <h3 className="chart-title">{title}</h3> : null}
      <div className="donut-wrap">
        <svg
          className="donut-svg"
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={title ?? 'Diagrama'}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--border)"
            strokeWidth={stroke}
          />
          {arcs.map((arc) => (
            <circle
              key={arc.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={arc.color}
              strokeWidth={stroke}
              strokeDasharray={arc.dash}
              strokeDashoffset={-arc.offset}
              strokeLinecap="butt"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ))}
          {centerValue ? (
            <text
              x="50%"
              y={centerLabel ? '46%' : '52%'}
              textAnchor="middle"
              className="donut-center-value"
            >
              {centerValue}
            </text>
          ) : null}
          {centerLabel ? (
            <text
              x="50%"
              y="58%"
              textAnchor="middle"
              className="donut-center-label"
            >
              {centerLabel}
            </text>
          ) : null}
        </svg>
        <ul className="donut-legend">
          {arcs.map((arc) => (
            <li key={arc.label}>
              <span className="swatch" style={{ background: arc.color }} />
              <span>
                {arc.label}{' '}
                <strong>
                  {Math.round(arc.value)} ({arc.pct}%)
                </strong>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
