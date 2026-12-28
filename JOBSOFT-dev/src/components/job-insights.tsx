'use client'

import React, { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Zap,
  BarChart3,
  TrendingUp,
  Building2,
  MapPin,
  DollarSign,
  Search,
  Sparkles,
} from 'lucide-react'
import { motion } from 'framer-motion'

interface JobInsight {
  id: string
  title: string
  company: string
  location: string
  salaryRange?: string
  description: string
  skills: string[]
  source: string
  url?: string
  postedDate: string
}

interface MarketTrend {
  skill: string
  demand: number
  growth: string
  averageSalary: number
  jobCount: number
}

interface JobMarketData {
  insights: JobInsight[]
  trends: MarketTrend[]
  salaryBenchmarks: {
    role: string
    location: string
    min: number
    max: number
    median: number
  }[]
  summary: {
    totalJobs: number
    averageSalary: number
    topSkills: string[]
    hotCompanies: string[]
  }
}

export function JobInsights() {
  const [data, setData] = useState<JobMarketData | null>(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('Cloud Support Engineer')
  const [location, setLocation] = useState('Melbourne')

  const loadInsights = async (q = query, loc = location) => {
    try {
      setLoading(true)
      const params = new URLSearchParams({
        q,
        location: loc,
        experience: 'entry',
      })
      const response = await fetch(`/api/job-insights?${params}`)
      if (response.ok) {
        setData(await response.json())
      }
    } catch (error) {
      console.error('Failed to load job insights:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInsights()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-600 border-t-transparent" />
      </div>
    )
  }

  if (!data) {
    return (
      <Card className="border-dashed">
        <CardContent className="py-12 text-center text-slate-600">
          Unable to load insights right now. Try refreshing.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-amber-500" />
          <h2 className="text-2xl font-bold text-gray-900">Job Insights</h2>
        </div>
        <form
          className="flex flex-col sm:flex-row gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            loadInsights()
          }}
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Role"
            className="sm:w-56"
          />
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location"
            className="sm:w-40"
          />
          <Button type="submit" disabled={loading}>
            <Search className="h-4 w-4 mr-2" />
            Search
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          icon={<BarChart3 className="h-5 w-5 text-blue-600" />}
          label="Open roles"
          value={data.summary.totalJobs.toLocaleString()}
        />
        <SummaryCard
          icon={<DollarSign className="h-5 w-5 text-green-600" />}
          label="Avg salary"
          value={`$${data.summary.averageSalary.toLocaleString()}`}
        />
        <SummaryCard
          icon={<TrendingUp className="h-5 w-5 text-purple-600" />}
          label="Top skill"
          value={data.summary.topSkills[0] || '—'}
        />
        <SummaryCard
          icon={<Building2 className="h-5 w-5 text-orange-600" />}
          label="Hot company"
          value={data.summary.hotCompanies[0] || '—'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 shadow-md border-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Zap className="h-5 w-5 text-amber-500" />
              Market matches
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.insights.slice(0, 6).map((job, index) => (
              <motion.div
                key={job.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="rounded-lg border border-slate-100 bg-slate-50/80 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">{job.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" />
                        {job.company}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {job.location}
                      </span>
                    </div>
                  </div>
                  {job.salaryRange && (
                    <Badge variant="secondary" className="bg-green-50 text-green-700">
                      {job.salaryRange}
                    </Badge>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-600 line-clamp-2">{job.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {job.skills.slice(0, 4).map((skill) => (
                    <Badge key={skill} variant="outline" className="text-xs">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </motion.div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="shadow-md border-0">
            <CardHeader>
              <CardTitle className="text-lg">Skill demand</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.trends.slice(0, 6).map((trend) => (
                <div key={trend.skill} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800">{trend.skill}</span>
                    <span className={trend.growth.startsWith('+') ? 'text-green-600' : 'text-red-500'}>
                      {trend.growth}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-teal-400"
                      style={{ width: `${Math.min(trend.demand, 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="shadow-md border-0">
            <CardHeader>
              <CardTitle className="text-lg">Salary benchmarks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.salaryBenchmarks.map((row) => (
                <div
                  key={row.role}
                  className="rounded-lg bg-slate-50 px-3 py-2 text-sm"
                >
                  <div className="font-medium text-slate-900">{row.role}</div>
                  <div className="text-slate-600">
                    ${row.min.toLocaleString()} – ${row.max.toLocaleString()}
                    <span className="text-slate-400"> · median ${row.median.toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function SummaryCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <Card className="shadow-sm border-0 bg-white">
      <CardContent className="pt-5 pb-4">
        <div className="flex items-center gap-2 text-slate-500 text-sm mb-1">
          {icon}
          {label}
        </div>
        <div className="text-xl font-bold text-slate-900 truncate">{value}</div>
      </CardContent>
    </Card>
  )
}
