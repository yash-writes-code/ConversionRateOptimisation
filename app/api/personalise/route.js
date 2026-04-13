import { runPersonalisation } from "@/pipeline/runPersonalisation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const formData = await request.formData();
    const result = await runPersonalisation(formData);
    return Response.json(result);
  } catch (error) {
    console.error("[/api/personalise] pipeline failed", {
      message: error?.message,
      name: error?.name,
      statusCode: error?.statusCode,
      stack: error?.stack,
      responseData: error?.response?.data
    });

    const status = typeof error.statusCode === "number" ? error.statusCode : 500;

    return Response.json(
      {
        success: false,
        error: error.message || "Troopod pipeline failed."
      },
      { status }
    );
  }
}
