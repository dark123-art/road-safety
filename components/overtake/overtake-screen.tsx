'use client'

import { MoveHorizontal, Route } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Segmented } from '@/components/rs/segmented'
import { PageHeader } from '@/components/rs/states'
import { RoadAudit } from './road-audit'
import { SingleOvertake } from './single-overtake'

type Mode = 'single' | 'audit'

export function OvertakeScreen() {
  const [mode, setMode] = useState<Mode>('single')
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Can I pass?"
        description="Check one overtake, or audit a whole road for the stretches where passing goes wrong."
      />
      <Segmented
        label="Mode"
        hideLabel
        size="lg"
        className="max-w-md"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'single', label: 'One overtake', icon: MoveHorizontal },
          { value: 'audit', label: 'Road audit', icon: Route },
        ]}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          initial={{ opacity: 0, x: mode === 'audit' ? 24 : -24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: mode === 'audit' ? -24 : 24 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          {mode === 'single' ? <SingleOvertake /> : <RoadAudit />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
