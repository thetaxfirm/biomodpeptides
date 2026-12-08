import { requireStaff } from '@/lib/auth';
import { database } from '@/lib/runtime';
import { campaignReport } from '@/lib/campaign-report';
import { ReportWindowError } from '@/lib/report-window';
export const dynamic = 'force-dynamic';
export async function GET(req:Request) {
  let authorized=false;
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  try {
    const report=await campaignReport({requireAdmin:async()=>{await requireStaff('reports:read');authorized=true;},database},new URL(req.url).searchParams);
    return Response.json(report,{headers});
  } catch (error) {
    const status=!authorized?403:error instanceof ReportWindowError?400:503;
    const message=!authorized?'Report access required.':error instanceof ReportWindowError?error.message:'Campaign report unavailable. Totals are unknown; please retry.';
    return Response.json({error:message},{status,headers});
  }
}
