import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

interface LeaderboardUser {
  id: string
  username: string
  firstName: string
  lastName: string
  country: string
  totalApplications: number
  successRate: number
  interviewRate: number
  offerCount: number
  avgResponseTime: number
  lastActive: Date
  rank: number
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const metric = searchParams.get('metric') || 'applications'
    const period = searchParams.get('period') || 'all'
    const country = searchParams.get('country')
    const scope = searchParams.get('scope') || 'global' // 'friends' | 'global'
    const limit = parseInt(searchParams.get('limit') || '50', 10)

    let dateFilter: Record<string, unknown> = {}
    if (period !== 'all') {
      const now = new Date()
      const cutoffDate = new Date()

      switch (period) {
        case 'week':
          cutoffDate.setDate(now.getDate() - 7)
          break
        case 'month':
          cutoffDate.setMonth(now.getMonth() - 1)
          break
        case 'quarter':
          cutoffDate.setMonth(now.getMonth() - 3)
          break
        case 'year':
          cutoffDate.setFullYear(now.getFullYear() - 1)
          break
      }

      dateFilter = {
        appliedDate: {
          gte: cutoffDate,
        },
      }
    }

    let allowedUserIds: string[] | null = null
    if (scope === 'friends') {
      const friendships = await prisma.friendship.findMany({
        where: { userId: session.user.id },
        select: { friendId: true },
      })
      allowedUserIds = [session.user.id, ...friendships.map((f) => f.friendId)]
    }

    const users = await prisma.user.findMany({
      where: {
        isPublic: true,
        ...(country && country !== 'all' && { country }),
        ...(allowedUserIds && { id: { in: allowedUserIds } }),
      },
      select: {
        id: true,
        username: true,
        firstName: true,
        lastName: true,
        country: true,
        updatedAt: true,
        jobApplications: {
          where: dateFilter,
          select: {
            id: true,
            status: true,
            appliedDate: true,
            lastUpdated: true,
          },
        },
      },
    })

    const leaderboardData: LeaderboardUser[] = users
      .map((user) => {
        const applications = user.jobApplications
        const totalApplications = applications.length

        if (totalApplications === 0) {
          return {
            id: user.id,
            username: user.username,
            firstName: user.firstName || '',
            lastName: user.lastName || '',
            country: user.country || 'US',
            totalApplications: 0,
            successRate: 0,
            interviewRate: 0,
            offerCount: 0,
            avgResponseTime: 0,
            lastActive: user.updatedAt,
            rank: 0,
          }
        }

        const interviews = applications.filter((app) =>
          ['INTERVIEW', 'OFFER', 'EMPLOYED'].includes(app.status)
        ).length

        const offers = applications.filter((app) =>
          ['OFFER', 'EMPLOYED'].includes(app.status)
        ).length

        const responseTimes = applications
          .filter((app) => app.status !== 'APPLIED')
          .map((app) => {
            const applied = new Date(app.appliedDate).getTime()
            const responded = new Date(app.lastUpdated).getTime()
            return Math.ceil((responded - applied) / (1000 * 60 * 60 * 24))
          })

        const avgResponseTime =
          responseTimes.length > 0
            ? Math.round(
                responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length
              )
            : 0

        return {
          id: user.id,
          username: user.username,
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          country: user.country || 'US',
          totalApplications,
          successRate: Math.round((offers / totalApplications) * 100),
          interviewRate: Math.round((interviews / totalApplications) * 100),
          offerCount: offers,
          avgResponseTime,
          lastActive: user.updatedAt,
          rank: 0,
        }
      })
      .filter((user) => user.totalApplications > 0)

    leaderboardData.sort((a, b) => {
      let primary = 0
      switch (metric) {
        case 'applications':
        case 'totalApps':
          primary = b.totalApplications - a.totalApplications
          break
        case 'success':
          primary = b.successRate - a.successRate
          break
        case 'interviews':
        case 'interviewRate':
          primary = b.interviewRate - a.interviewRate
          break
        case 'offers':
        case 'offerRate':
          primary = b.offerCount - a.offerCount
          break
        case 'speed': {
          const aTime = a.avgResponseTime || 999
          const bTime = b.avgResponseTime || 999
          primary = aTime - bTime
          break
        }
        default:
          primary = b.totalApplications - a.totalApplications
      }
      if (primary !== 0) return primary
      // Stable tie-break: username so seed ranks stay predictable
      return a.username.localeCompare(b.username)
    })

    leaderboardData.forEach((user, index) => {
      user.rank = index + 1
    })

    const limitedResults = leaderboardData.slice(0, limit)
    const currentUser = leaderboardData.find((user) => user.id === session.user.id) || null

    const totalUsers = leaderboardData.length
    const avgApplications =
      totalUsers === 0
        ? 0
        : Math.round(
            leaderboardData.reduce((sum, user) => sum + user.totalApplications, 0) / totalUsers
          )
    const avgSuccessRate =
      totalUsers === 0
        ? 0
        : Math.round(
            leaderboardData.reduce((sum, user) => sum + user.successRate, 0) / totalUsers
          )

    return NextResponse.json({
      leaderboard: limitedResults,
      currentUser,
      summary: {
        totalUsers,
        avgApplications,
        avgSuccessRate,
        period,
        metric,
        country,
        scope,
      },
    })
  } catch (error) {
    console.error('Error fetching leaderboard:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
