import { NextRequest, NextResponse } from 'next/server';
import { getDb, type PartRecord } from '@/lib/db';
import { apiFailure, ApiError, memoryLimit, requireUser } from '@/lib/security';
import { objectId } from '@/lib/parts-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    // Room for a full 500-picture inventory to reload many times over.
    memoryLimit(`photo-read:${user._id}`, 6000, 600_000);
    const part = await (
      await getDb()
    )
      .collection<PartRecord>('parts')
      .findOne(
        { _id: objectId((await params).id), ownerId: user._id },
        { projection: { photo: 1 } },
      );
    if (!part) throw new ApiError(404, 'Picture not found.');
    const buffer = Buffer.isBuffer(part.photo) ? part.photo : part.photo.buffer;
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return apiFailure(error);
  }
}
