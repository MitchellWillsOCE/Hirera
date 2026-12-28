import { PrismaClient, JobStatus, Priority } from '../src/generated/prisma'
import bcrypt from 'bcryptjs'
import { demoAlexApplications } from '../src/lib/mock-data'

const prisma = new PrismaClient()

const DEMO_TAGS = ['IT Support', 'Cloud', 'Junior', 'Hybrid', 'Azure', 'AWS', 'Service Desk']

/** 8 friends — counts chosen so Alex (12 apps) is 4th; after +1 app Alex ties then beats #3 via username sort */
const FRIENDS: {
  username: string
  email: string
  firstName: string
  lastName: string
  country: string
  applicationCount: number
}[] = [
  { username: 'maya_hunt', email: 'maya.hunt@example.com', firstName: 'Maya', lastName: 'Hunt', country: 'AU', applicationCount: 20 },
  { username: 'jordan_apps', email: 'jordan.apps@example.com', firstName: 'Jordan', lastName: 'Apps', country: 'AU', applicationCount: 17 },
  // 13 apps — ranks #3 above Alex (12). After Alex adds one, both at 13; alex_demo sorts before sam_cloud → Alex #3
  { username: 'sam_cloud', email: 'sam.cloud@example.com', firstName: 'Sam', lastName: 'Cloud', country: 'AU', applicationCount: 13 },
  { username: 'riley_tech', email: 'riley.tech@example.com', firstName: 'Riley', lastName: 'Tech', country: 'AU', applicationCount: 11 },
  { username: 'casey_it', email: 'casey.it@example.com', firstName: 'Casey', lastName: 'Ito', country: 'AU', applicationCount: 10 },
  { username: 'morgan_desk', email: 'morgan.desk@example.com', firstName: 'Morgan', lastName: 'Desk', country: 'NZ', applicationCount: 9 },
  { username: 'avery_ops', email: 'avery.ops@example.com', firstName: 'Avery', lastName: 'Ops', country: 'AU', applicationCount: 8 },
  { username: 'harper_net', email: 'harper.net@example.com', firstName: 'Harper', lastName: 'Nett', country: 'AU', applicationCount: 7 },
]

/** ~20 global job seekers (not friends) with realistic counts around/above/below Alex */
const GLOBAL_USERS: {
  username: string
  email: string
  firstName: string
  lastName: string
  country: string
  applicationCount: number
}[] = [
  { username: 'noah_seek', email: 'noah.seek@example.com', firstName: 'Noah', lastName: 'Seek', country: 'US', applicationCount: 28 },
  { username: 'luna_jobs', email: 'luna.jobs@example.com', firstName: 'Luna', lastName: 'Jobs', country: 'CA', applicationCount: 24 },
  { username: 'owen_hire', email: 'owen.hire@example.com', firstName: 'Owen', lastName: 'Hire', country: 'GB', applicationCount: 22 },
  { username: 'zara_apply', email: 'zara.apply@example.com', firstName: 'Zara', lastName: 'Apply', country: 'DE', applicationCount: 19 },
  { username: 'leo_career', email: 'leo.career@example.com', firstName: 'Leo', lastName: 'Career', country: 'IN', applicationCount: 18 },
  { username: 'mia_track', email: 'mia.track@example.com', firstName: 'Mia', lastName: 'Track', country: 'US', applicationCount: 16 },
  { username: 'eli_offer', email: 'eli.offer@example.com', firstName: 'Eli', lastName: 'Offer', country: 'FR', applicationCount: 15 },
  { username: 'nina_stage', email: 'nina.stage@example.com', firstName: 'Nina', lastName: 'Stage', country: 'SG', applicationCount: 14 },
  { username: 'kai_pipeline', email: 'kai.pipeline@example.com', firstName: 'Kai', lastName: 'Pipe', country: 'JP', applicationCount: 13 },
  { username: 'ruby_board', email: 'ruby.board@example.com', firstName: 'Ruby', lastName: 'Board', country: 'US', applicationCount: 12 },
  { username: 'finn_resume', email: 'finn.resume@example.com', firstName: 'Finn', lastName: 'Resume', country: 'IE', applicationCount: 11 },
  { username: 'ivy_search', email: 'ivy.search@example.com', firstName: 'Ivy', lastName: 'Search', country: 'CA', applicationCount: 10 },
  { username: 'jude_apply', email: 'jude.apply@example.com', firstName: 'Jude', lastName: 'Apply', country: 'GB', applicationCount: 9 },
  { username: 'vera_cloud', email: 'vera.cloud@example.com', firstName: 'Vera', lastName: 'Cloud', country: 'NL', applicationCount: 8 },
  { username: 'cole_junior', email: 'cole.junior@example.com', firstName: 'Cole', lastName: 'Junior', country: 'US', applicationCount: 7 },
  { username: 'emma_support', email: 'emma.support@example.com', firstName: 'Emma', lastName: 'Support', country: 'AU', applicationCount: 6 },
  { username: 'theo_helpdesk', email: 'theo.helpdesk@example.com', firstName: 'Theo', lastName: 'Help', country: 'DE', applicationCount: 5 },
  { username: 'aria_entry', email: 'aria.entry@example.com', firstName: 'Aria', lastName: 'Entry', country: 'IN', applicationCount: 4 },
  { username: 'beau_first', email: 'beau.first@example.com', firstName: 'Beau', lastName: 'First', country: 'US', applicationCount: 3 },
  { username: 'cara_start', email: 'cara.start@example.com', firstName: 'Cara', lastName: 'Start', country: 'CA', applicationCount: 2 },
]

const AU_COMPANIES = [
  'Atlassian', 'Canva', 'REA Group', 'Seek', 'Culture Amp', 'Afterpay',
  'WiseTech', 'Xero', 'MYOB', 'Telstra', 'Optus', 'NAB', 'ANZ', 'Suncorp',
  'Flight Centre', 'Domain', 'Envato', 'SafetyCulture', 'Employment Hero', 'Linktree',
]

const AU_LOCATIONS = ['Brisbane, QLD', 'Melbourne, VIC', 'Sydney, NSW', 'Perth, WA', 'Remote, AU']
const ROLES = [
  'IT Support Officer', 'Junior Cloud Engineer', 'Service Desk Analyst',
  'Desktop Support Technician', 'Junior DevOps Engineer', 'Cloud Support Associate',
  'IT Service Desk Officer', 'Associate Cloud Engineer', 'Help Desk Analyst',
]

const STATUSES: JobStatus[] = [
  JobStatus.APPLIED,
  JobStatus.APPLIED,
  JobStatus.SCREENING,
  JobStatus.INTERVIEW,
  JobStatus.OFFER,
  JobStatus.REJECTED,
]

function daysAgo(n: number): Date {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(10 + (n % 5), (n * 7) % 60, 0, 0)
  return d
}

async function createAppsForUser(
  userId: string,
  count: number,
  tagIds: string[],
  options?: { useAlexDemoSet?: boolean }
) {
  if (options?.useAlexDemoSet) {
    for (const app of demoAlexApplications) {
      const jobApp = await prisma.jobApplication.create({
        data: {
          jobTitle: app.jobTitle,
          company: app.company,
          location: app.location,
          salary: app.salary,
          salaryCurrency: app.salaryCurrency || 'AUD',
          notes: app.notes,
          status: app.status.toUpperCase() as JobStatus,
          priority: app.priority.toUpperCase() as Priority,
          appliedDate: app.appliedDate,
          userId,
        },
      })
      await prisma.activityLog.create({
        data: {
          userId,
          jobApplicationId: jobApp.id,
          action: 'CREATE',
          description: `Applied to ${app.jobTitle} at ${app.company}`,
          timestamp: app.appliedDate,
        },
      })
      for (const tagId of tagIds.slice(0, 3)) {
        await prisma.jobApplicationTag.create({
          data: { jobApplicationId: jobApp.id, tagId },
        })
      }
    }
    return demoAlexApplications.length
  }

  for (let i = 0; i < count; i++) {
    const appliedDate = daysAgo(2 + i * 2 + (i % 3))
    const status = STATUSES[i % STATUSES.length]
    const jobApp = await prisma.jobApplication.create({
      data: {
        jobTitle: ROLES[i % ROLES.length],
        company: AU_COMPANIES[i % AU_COMPANIES.length],
        location: AU_LOCATIONS[i % AU_LOCATIONS.length],
        salary: 65000 + (i % 8) * 3000,
        salaryCurrency: 'AUD',
        notes: `Tracking ${status.toLowerCase()} stage for demo leaderboard.`,
        status,
        priority: i % 3 === 0 ? Priority.HIGH : Priority.MEDIUM,
        appliedDate,
        userId,
      },
    })
    await prisma.activityLog.create({
      data: {
        userId,
        jobApplicationId: jobApp.id,
        action: 'CREATE',
        description: `Applied to ${jobApp.jobTitle} at ${jobApp.company}`,
        timestamp: appliedDate,
      },
    })
    for (const tagId of tagIds.slice(0, 2 + (i % 2))) {
      await prisma.jobApplicationTag
        .create({ data: { jobApplicationId: jobApp.id, tagId } })
        .catch(() => null)
    }
  }
  return count
}

async function main() {
  console.log('🌱 Seeding Hirera demo leaderboard data...')

  await prisma.achievement.deleteMany({})
  await prisma.goal.deleteMany({})
  await prisma.analytics.deleteMany({})
  await prisma.activityLog.deleteMany({})
  await prisma.jobApplicationTag.deleteMany({})
  await prisma.jobApplication.deleteMany({})
  await prisma.friendship.deleteMany({})
  await prisma.tag.deleteMany({})
  await prisma.notification.deleteMany({})
  await prisma.session.deleteMany({})
  await prisma.account.deleteMany({})
  await prisma.user.deleteMany({})

  const passwordHash = await bcrypt.hash('password123', 10)

  const tags = []
  for (const name of DEMO_TAGS) {
    tags.push(await prisma.tag.create({ data: { name } }))
  }
  const tagIds = tags.map((t) => t.id)

  // Alex Demo — 12 Brisbane/Melbourne apps
  const alex = await prisma.user.create({
    data: {
      username: 'alex_demo',
      email: 'alex@example.com',
      password: passwordHash,
      firstName: 'Alex',
      lastName: 'Demo',
      country: 'AU',
      isPublic: true,
    },
  })
  const alexApps = await createAppsForUser(alex.id, 12, tagIds, { useAlexDemoSet: true })
  console.log(`   ✓ Alex Demo (${alexApps} apps)`)

  await prisma.goal.create({
    data: {
      userId: alex.id,
      type: 'INTERVIEWS',
      target: 3,
      achieved: 1,
      period: 'MONTHLY',
      description: 'Land 3 interviews this month',
      isActive: true,
    },
  })

  // Friends
  const friendUsers = []
  for (const profile of FRIENDS) {
    const user = await prisma.user.create({
      data: {
        username: profile.username,
        email: profile.email,
        password: passwordHash,
        firstName: profile.firstName,
        lastName: profile.lastName,
        country: profile.country,
        isPublic: true,
      },
    })
    await createAppsForUser(user.id, profile.applicationCount, tagIds)
    await prisma.friendship.create({
      data: { userId: alex.id, friendId: user.id },
    })
    friendUsers.push({ ...profile, id: user.id })
    console.log(`   ✓ Friend ${profile.firstName} ${profile.lastName} (${profile.applicationCount} apps)`)
  }

  // Global users (not in Alex's friend list)
  for (const profile of GLOBAL_USERS) {
    const user = await prisma.user.create({
      data: {
        username: profile.username,
        email: profile.email,
        password: passwordHash,
        firstName: profile.firstName,
        lastName: profile.lastName,
        country: profile.country,
        isPublic: true,
      },
    })
    await createAppsForUser(user.id, profile.applicationCount, tagIds)
    console.log(`   ✓ Global ${profile.firstName} ${profile.lastName} (${profile.applicationCount} apps)`)
  }

  // Light analytics for Alex
  await prisma.analytics.create({
    data: {
      userId: alex.id,
      period: 'monthly',
      date: new Date(),
      totalApps: alexApps,
      responsesRate: 42,
      interviewRate: 25,
      offerRate: 16,
      avgResponseTime: 5,
    },
  })

  console.log('\n📈 Demo seed summary:')
  console.log(`   Alex Demo: ${alexApps} apps → expected friends rank #4`)
  console.log(`   Friends: ${friendUsers.length}`)
  console.log(`   Global extras: ${GLOBAL_USERS.length}`)
  console.log('   After Alex adds 1 app → friends rank #3 (beats sam_cloud on username tie-break)')
  console.log('\n✅ Seeding completed')
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
