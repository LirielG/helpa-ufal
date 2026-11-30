import { useParams } from "react-router";
import { Footer } from "@/components/Footer";
import { SiteHeader } from "@/components/SiteHeader";
import { ValidationPanel } from "@/features/certificate-validation/components/ValidationPanel";
import { PageTitle } from "@/components/PageTitle";

/**
 * Public page where whoever received a HELPA certificate checks it, reached
 * from the printed QR code (`/validate/<code>`) or by typing the printed
 * address (`/validate`). Both paths are printed on issued PDFs, so they can
 * never change.
 *
 * The readers usually have no account and are checking someone else's
 * document, so the validation itself behaves the same for visitors and
 * signed-in users; only the site header follows the session.
 */
export function CertificateValidation() {
  const { validationCode = "" } = useParams<{ validationCode: string }>();
  // Trimmed like a typed code, so a link copied with a stray space behaves
  // the same as typing it.
  const code = validationCode.trim();

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      <PageTitle title="Validar certificado" />
      <SiteHeader />

      <main className="flex-1 py-12 px-4">
        <div className="max-w-2xl mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Validar certificado
            </h1>
            <p className="mt-2 text-gray-600">
              Digite o código impresso no certificado para confirmar se ele é
              autêntico e ver as horas que ele atesta.
            </p>
          </div>

          <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8">
            {/* Remounted per code: the field and the answer always match the URL. */}
            <ValidationPanel key={code} code={code} />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
