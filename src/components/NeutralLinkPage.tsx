import { BrandLogo } from './BrandLogo';

/**
 * Neutral public fallback for invalid, incomplete, revoked, expired, or unknown links.
 * Deliberately renders zero login controls, zero redirects, and zero references to internal routes.
 */
export function NeutralLinkPage() {
  return (
    <div className="min-h-dvh bg-[#09090B] text-white flex flex-col items-center justify-center px-4 py-10">
      <main className="w-full max-w-md rounded-3xl bg-[#121216] border border-[#26262E] p-7 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-[#1A1A20] border border-[#26262E] flex items-center justify-center mx-auto">
          <BrandLogo size={38} />
        </div>
        <div className="space-y-2">
          <p className="font-display text-lg font-bold tracking-tight">
            Lucca <span className="text-[#D4AF37]">Cell</span>
          </p>
          <h1 className="font-display text-xl font-bold text-white">
            Link inválido ou expirado
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Não foi possível exibir este acompanhamento. O endereço pode estar incompleto,
            expirado ou desativado.
          </p>
        </div>
        <p className="text-xs text-zinc-500 pt-2 border-t border-[#26262E]">
          Se você é cliente, confira se copiou o link completo enviado pelo nosso atendimento ou
          solicite um novo link.
        </p>
      </main>
    </div>
  );
}
