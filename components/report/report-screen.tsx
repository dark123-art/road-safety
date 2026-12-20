'use client'

import { Download, Printer } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo } from 'react'
import { useApp } from '@/components/providers/app-provider'
import { RatingChip } from '@/components/rs/chips'
import { CountUp } from '@/components/rs/count-up'
import { HazardBadge } from '@/components/rs/hazard-icon'
import { RiskStrip } from '@/components/rs/risk-strip'
import { Card, ErrorState, ListSkeleton, PageHeader, btn } from '@/components/rs/states'
import { useHazards } from '@/hooks/use-hazards'
import { PRIORITY } from '@/lib/config'
import { downloadText, toCsv } from '@/lib/csv'
import { formatDistance } from '@/lib/geo'
import { buildFixList } from '@/lib/priority'
import { hazardState } from '@/lib/risk'
import { useSpeedEvents } from '@/lib/speed-log'
import { speedStats } from '@/lib/speed-stats'

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

export function ReportScreen() {
  const { audit } = useApp()
  const { hazards, error, isLoading, mutate } = useHazards()
  const fixes = useMemo(() => buildFixList(hazards, audit.stretches, false), [hazards, audit.stretches])
  const top = fixes.slice(0, PRIORITY.topForReport)
  const speedEvents = useSpeedEvents()
  const realSpeed = speedEvents.filter((e) => e.source === 'phone')
  const speedDemo = !realSpeed.length && speedEvents.length > 0
  const speed = speedStats(speedDemo ? speedEvents : realSpeed)

  const stats = useMemo(() => {
    let confirmed = 0
    let pending = 0
    let fixed = 0
    let reports = 0
    for (const h of hazards) {
      const s = hazardState(h)
      if (s === 'confirmed') confirmed++
      else if (s === 'pending') pending++
      else fixed++
      reports += h.riders
    }
    return { confirmed, pending, fixed, reports }
  }, [hazards])

  const riskyM = audit.stretches.reduce((sum, s) => sum + s.lengthM, 0)
  const riskyPct = audit.totalM ? (riskyM / audit.totalM) * 100 : 0

  const exportCsv = () =>
    downloadText(
      'road-sense-report.csv',
      toCsv(
        ['Rank', 'Rating', 'Issue', 'Place', 'Latitude', 'Longitude', 'Suggested fix'],
        top.map((i) => [i.rank, i.rating, i.title, i.place, i.lat.toFixed(6), i.lon.toFixed(6), i.fix]),
      ),
    )

  if (error) return <ErrorState message={error.message} onRetry={() => void mutate()} />

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Road condition report"
        description={`${audit.name} · prepared ${dateFmt.format(new Date())}`}
        actions={
          <>
            <button type="button" className={btn.secondary} onClick={exportCsv}>
              <Download className="size-4" aria-hidden="true" />
              CSV
            </button>
            <button type="button" className={btn.primary} onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden="true" />
              Print or save PDF
            </button>
          </>
        }
      />

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Confirmed hazards', value: stats.confirmed },
          { label: 'Waiting for riders', value: stats.pending },
          { label: 'Repaired', value: stats.fixed },
          { label: 'Rider reports', value: stats.reports },
        ].map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, type: 'spring', stiffness: 280, damping: 28 }}
          >
            <Card className="flex flex-col gap-1 p-4">
              <span className="text-sm text-muted-foreground">{s.label}</span>
              <CountUp value={s.value} className="text-3xl font-semibold tabular-nums" />
            </Card>
          </motion.div>
        ))}
      </section>

      {speed.tooFast > 0 && (
        <Card className="flex flex-col gap-2 p-5 print-avoid-break">
          <h2 className="text-base font-semibold">{`Did warnings slow riders down?${speedDemo ? ' (demo rides)' : ''}`}</h2>
          <p className="text-sm leading-relaxed">
            {`Riders were too fast for the hazard ahead ${speed.tooFast} times when warned. ${speed.slowedInTime} of them (${speed.slowedPct}%) slowed to within 5 km/h of the safe speed by the hazard. Average speed went from ${speed.avgWarnedKmh} km/h at the warning to ${speed.avgAtHazardKmh} km/h at the hazard.`}
          </p>
          <p className="text-xs text-muted-foreground">Recorded on this phone. Safe speeds follow a simple rule per hazard type, not an engineering standard.</p>
        </Card>
      )}

      <Card className="flex flex-col gap-4 p-5 print-avoid-break">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-base font-semibold">Overtaking risk along the road</h2>
          <p className="text-sm text-muted-foreground">
            {audit.stretches.length} risky stretches · {formatDistance(riskyM)} of {formatDistance(audit.totalM)} (
            <CountUp value={riskyPct} decimals={0} suffix="%" />)
          </p>
        </div>
        <RiskStrip steps={audit.steps} stretches={audit.stretches} totalM={audit.totalM} />
      </Card>

      <section aria-labelledby="top-fixes" className="flex flex-col gap-3">
        <h2 id="top-fixes" className="text-lg font-semibold">
          Top {top.length} to fix
        </h2>
        {isLoading && !hazards.length ? (
          <ListSkeleton rows={5} />
        ) : (
          <div className="overflow-hidden rounded-2xl border bg-card shadow-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-3 sm:px-4 font-semibold">
                    #
                  </th>
                  <th scope="col" className="px-3 py-3 sm:px-4 font-semibold">
                    Issue
                  </th>
                  <th scope="col" className="hidden px-3 py-3 sm:px-4 font-semibold md:table-cell">
                    Suggested fix
                  </th>
                  <th scope="col" className="px-3 py-3 sm:px-4 font-semibold">
                    Rating
                  </th>
                </tr>
              </thead>
              <tbody>
                {top.map((item, i) => (
                  <motion.tr
                    key={item.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.2 + i * 0.04 }}
                    className="border-t align-top"
                  >
                    <td className="px-3 py-3 sm:px-4 font-semibold tabular-nums text-muted-foreground">{item.rank}</td>
                    <td className="px-3 py-3 sm:px-4">
                      <div className="flex items-start gap-3">
                        <HazardBadge kind={item.kind} size="sm" />
                        <div className="flex min-w-0 flex-col">
                          <span className="font-semibold">{item.title}</span>
                          <span className="text-muted-foreground">{item.place}</span>
                          <span className="pt-1 leading-relaxed md:hidden">{item.fix}</span>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3 sm:px-4 leading-relaxed md:table-cell">{item.fix}</td>
                    <td className="whitespace-nowrap px-3 py-3 sm:px-4">
                      <RatingChip rating={item.rating} />
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-pretty text-xs leading-relaxed text-muted-foreground">
        Hazards come from phone motion sensors of riders who passed this road and are confirmed once enough different riders feel them. Overtaking
        risk is a model of sight distance, not a measurement. Treat both as a guide for inspection.
      </p>
    </div>
  )
}
