import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldAlert, Trash2, UserCheck, UserPlus, UserX, X } from 'lucide-react';
import { SCHEMA_LIMITS, type StaffDirectoryMember, type UserRole } from '../types';
import { createStaffUser, deleteStaffUser, updateStaffAccess } from '../services/storeService';
import { useAuth } from '../contexts/AuthContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';
import { formatShortDate, formatTitleName } from '../utils/formatters';

interface TeamViewProps {
  staff: StaffDirectoryMember[];
  loading: boolean;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function TeamView({ staff, loading, onNotify }: TeamViewProps) {
  const { profile } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('vendedor');
  const [creating, setCreating] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffDirectoryMember | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [authProviderNotice, setAuthProviderNotice] = useState(false);

  useEffect(() => {
    if (!modalOpen && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modalOpen && !creating) setModalOpen(false);
        if (deleteTarget && !deleting) setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, creating, deleteTarget, deleting]);

  if (!profile || profile.role !== 'admin') return null;

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < SCHEMA_LIMITS.DISPLAY_NAME_MIN) {
      onNotify('error', 'Informe o nome completo do vendedor.');
      return;
    }
    if (username.trim().length < SCHEMA_LIMITS.USERNAME_MIN) {
      onNotify('error', 'O usuário precisa ter pelo menos 3 caracteres.');
      return;
    }
    if (password.length < 12) {
      onNotify('error', 'A senha inicial precisa ter no mínimo 12 caracteres.');
      return;
    }

    setCreating(true);
    setAuthProviderNotice(false);
    try {
      const formattedName = formatTitleName(displayName);
      await createStaffUser(
        {
          displayName: formattedName,
          username: username.trim(),
          password,
          role,
        },
        {
          uid: profile.uid,
          displayName: profile.displayName,
          role: profile.role,
        }
      );
      onNotify('success', `Acesso criado para ${formattedName}.`);
      setDisplayName('');
      setUsername('');
      setPassword('');
      setRole('vendedor');
      setModalOpen(false);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        onNotify('error', 'Este nome de usuário já está em uso. Escolha outro.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthProviderNotice(true);
        onNotify(
          'error',
          'Ative o provedor E-mail/Senha no Console do Firebase Authentication para criar vendedores.'
        );
      } else if (code === 'auth/weak-password') {
        onNotify('error', 'A senha é muito fraca. Use ao menos 12 caracteres.');
      } else {
        onNotify('error', 'Não foi possível criar o usuário. Tente novamente.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (member: StaffDirectoryMember) => {
    if (member.uid === profile.uid) {
      onNotify('info', 'Você não pode bloquear o seu próprio acesso.');
      return;
    }
    setUpdatingUid(member.uid);
    try {
      await updateStaffAccess(
        member,
        { active: !member.active, role: member.role },
        { uid: profile.uid, displayName: profile.displayName, role: profile.role }
      );
      onNotify(
        'success',
        `${member.displayName} ${!member.active ? 'reativado' : 'bloqueado'} com sucesso.`
      );
    } catch {
      onNotify('error', 'Não foi possível atualizar o status de acesso.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleToggleRole = async (member: StaffDirectoryMember) => {
    if (member.uid === profile.uid) {
      onNotify('info', 'Você não pode alterar o próprio perfil aqui.');
      return;
    }
    const nextRole: UserRole = member.role === 'admin' ? 'vendedor' : 'admin';
    setUpdatingUid(member.uid);
    try {
      await updateStaffAccess(
        member,
        { active: member.active, role: nextRole },
        { uid: profile.uid, displayName: profile.displayName, role: profile.role }
      );
      onNotify(
        'success',
        `Perfil de ${member.displayName} alterado para ${
          nextRole === 'admin' ? 'Administrador' : 'Vendedor'
        }.`
      );
    } catch {
      onNotify('error', 'Não foi possível alterar o perfil do usuário.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteStaffUser(deleteTarget, {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
      onNotify(
        'success',
        `Usuário ${formatTitleName(deleteTarget.displayName)} removido. O acesso foi revogado imediatamente.`
      );
      setDeleteTarget(null);
    } catch {
      onNotify('error', 'Não foi possível excluir este usuário. Tente novamente.');
    } finally {
      setDeleting(false);
    }
  };

  const bootstrappedUsername = BOOTSTRAPPED_ADMIN_EMAIL.split('@')[0].toLowerCase();
  const activeCount = staff.filter((m) => m.active).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3.5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-white leading-tight">
            Equipe e Controle de Acesso
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            {activeCount} usuários ativos · {staff.length} cadastrados
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="w-full sm:w-auto h-11 px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.98] shadow-sm shadow-[#D4AF37]/15"
        >
          <UserPlus className="w-4 h-4" />
          <span>Novo Vendedor</span>
        </button>
      </div>

      {authProviderNotice && (
        <div className="rounded-2xl bg-[#1C180E] border border-[#D4AF37]/40 p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-200 space-y-1 leading-relaxed">
            <p className="font-semibold text-[#D4AF37]">
              Ação necessária no Console do Firebase
            </p>
            <p>
              Para criar contas com usuário e senha, acesse o Console do Firebase do projeto, abra{' '}
              <strong>Authentication &gt; Sign-in method</strong> e ative o provedor{' '}
              <strong>E-mail/senha</strong>.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 bg-[#121216] border border-[#26262E] rounded-2xl animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
          {staff.map((member) => {
            const isSelf = member.uid === profile.uid;
            const isBusy = updatingUid === member.uid;

            return (
              <div
                key={member.uid}
                className="bg-[#111114] border border-white/[0.07] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="font-display font-semibold text-base text-white truncate">
                        {formatTitleName(member.displayName)}
                      </h2>
                      {isSelf && (
                        <span className="text-xs text-[#EED06B] font-medium whitespace-nowrap">
                          Você
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 font-mono-tabular mt-0.5">
                      @{member.username}
                      <span className="text-zinc-600 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-sans">
                        {member.role === 'admin' ? 'Administrador' : 'Vendedor'}
                      </span>
                      <span className="text-zinc-600 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className={member.active ? 'text-emerald-400' : 'text-red-400'}>
                        {member.active ? 'Ativo' : 'Bloqueado'}
                      </span>
                    </p>
                  </div>

                  <span className="text-xs text-zinc-500 font-mono-tabular whitespace-nowrap">
                    {formatShortDate(member.updatedAt)}
                  </span>
                </div>

                {!isSelf && (
                  <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleRole(member)}
                      className="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.08] text-xs font-medium text-zinc-200 transition-all duration-150 whitespace-nowrap active:scale-[0.97]"
                    >
                      {member.role === 'admin' ? 'Tornar Vendedor' : 'Tornar Admin'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleActive(member)}
                      className={`h-9 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap ring-1 ring-inset active:scale-[0.97] ${
                        member.active
                          ? 'bg-amber-500/[0.08] hover:bg-amber-500/[0.16] text-amber-300 ring-amber-500/25'
                          : 'bg-emerald-500/[0.08] hover:bg-emerald-500/[0.16] text-emerald-300 ring-emerald-500/25'
                      }`}
                    >
                      {member.active ? (
                        <>
                          <UserX className="w-3.5 h-3.5" />
                          <span>Bloquear</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Reativar</span>
                        </>
                      )}
                    </button>
                    {member.username.toLowerCase() !== bootstrappedUsername && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeleteTarget(member)}
                        aria-label={`Excluir ${member.displayName}`}
                        className="h-9 px-3 rounded-xl bg-red-500/[0.08] hover:bg-red-500/[0.16] text-red-300 ring-1 ring-inset ring-red-500/25 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap active:scale-[0.97]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal / Bottom Sheet: Create Seller Account */}
      {modalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-user-title"
        >
          <div className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="sm:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#26262E] shrink-0">
              <h2 id="create-user-title" className="font-display text-lg font-bold text-white">
                Criar Acesso de Usuário
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="staff-name" className="block text-xs font-medium text-zinc-400">
                    Nome Completo
                  </label>
                  <input
                    id="staff-name"
                    type="text"
                    autoCapitalize="words"
                    maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    onBlur={() => setDisplayName((prev) => formatTitleName(prev))}
                    placeholder="Ex: Lucas Ferreira"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white placeholder:text-zinc-600 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="staff-username" className="block text-xs font-medium text-zinc-400">
                    Usuário de Login
                  </label>
                  <input
                    id="staff-username"
                    type="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    maxLength={SCHEMA_LIMITS.USERNAME_MAX}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ex: lucas.vendas"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white font-mono-tabular placeholder:text-zinc-600 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="staff-password" className="block text-xs font-medium text-zinc-400">
                    Senha Inicial (mínimo 12 caracteres)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="staff-password"
                      type={showPassword ? 'text' : 'password'}
                      minLength={12}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full min-h-[48px] pl-10 pr-12 rounded-xl bg-[#09090B] border border-[#26262E] text-white placeholder:text-zinc-600 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-400">Perfil de Acesso</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#09090B] border border-[#26262E] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setRole('vendedor')}
                      className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
                        role === 'vendedor'
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Vendedor
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('admin')}
                      className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
                        role === 'admin'
                          ? 'bg-[#D4AF37] text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Administrador
                    </button>
                  </div>
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-[#26262E] bg-[#121216] flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 font-semibold text-sm transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-[1.5] min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-60 text-black font-semibold text-sm transition-colors"
                >
                  {creating ? 'Criando...' : 'Criar Acesso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Delete Staff User */}
      {deleteTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-user-title"
        >
          <div className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#26262E]">
              <h2 id="delete-user-title" className="font-display text-lg font-bold text-white">
                Excluir Usuário
              </h2>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Fechar"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 sm:px-5 py-4 space-y-3 text-sm text-zinc-300 leading-relaxed">
              <p>
                Tem certeza que deseja excluir{' '}
                <strong className="text-white">{formatTitleName(deleteTarget.displayName)}</strong>{' '}
                (<span className="font-mono-tabular text-zinc-400">@{deleteTarget.username}</span>)?
              </p>
              <p className="text-xs text-zinc-400">
                O usuário perderá acesso ao painel imediatamente e sairá da lista da equipe.
                Vendas, ordens de serviço e registros de auditoria anteriores serão preservados.
              </p>
              <p className="text-xs text-amber-200/90 bg-amber-950/35 border border-amber-800/50 rounded-xl px-3 py-2.5">
                Para remover também o login/e-mail ou reutilizar o mesmo nome de usuário depois,
                exclua a conta em <strong>Firebase Console → Authentication → Users</strong>.
              </p>
            </div>

            <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-[#26262E] flex items-center gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 font-semibold text-sm transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-[1.3] min-h-[48px] px-4 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                {deleting ? 'Excluindo...' : 'Excluir Usuário'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
