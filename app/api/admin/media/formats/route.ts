// app/api/admin/media/formats/route.ts
import { withApi } from '@/lib/server/respond'
import { requireAdmin } from '@/lib/server/guard'
import dbConnect from '@/lib/db'
import { Media } from '@/lib/server/models/media'

export const GET = withApi(async () => {
  await requireAdmin()
  await dbConnect()
  const formats = (await Media.distinct('format')) as string[]
  return { formats: formats.sort() }
})
