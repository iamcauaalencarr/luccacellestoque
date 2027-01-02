export type TechGuideCategory =
  | 'parafusos'
  | 'tela_faceid'
  | 'bateria'
  | 'vedacao'
  | 'diagnostico'
  | 'bancada';

export interface TechGuideTable {
  headers: string[];
  rows: string[][];
}

export interface TechGuideSection {
  heading: string;
  body?: string;
  bullets?: string[];
  table?: TechGuideTable;
  warning?: string;
}

export interface TechGuideArticle {
  id: string;
  title: string;
  summary: string;
  category: TechGuideCategory;
  readTimeMin: number;
  appliesTo: string;
  sections: TechGuideSection[];
}

export interface SavedExternalArticle {
  id: string;
  title: string;
  url: string;
  source: 'Scribd' | 'iFixit' | 'YouTube' | 'PDF' | 'Outro';
  category: TechGuideCategory;
  deviceModel?: string;
  notes?: string;
  favorite?: boolean;
  createdAt: string;
}

export const TECH_GUIDE_CATEGORY_LABELS: Record<TechGuideCategory, string> = {
  parafusos: 'Parafusos & LSD',
  tela_faceid: 'Tela & Face ID',
  bateria: 'Bateria & Energia',
  vedacao: 'Abertura & Vedação',
  diagnostico: 'Erros & Diagnóstico',
  bancada: 'Fluxo de Bancada',
};

export const SCRIBD_QUICK_SEARCHES: { label: string; query: string; description: string }[] = [
  {
    label: 'Mapa de parafusos iPhone',
    query: 'mapa parafusos iphone tecnico',
    description: 'Esquemas e guias em PDF publicados no Scribd.',
  },
  {
    label: 'Guia troca de tela e Face ID',
    query: 'guia troca tela face id iphone',
    description: 'Procedimentos de transferência de flex e sensores.',
  },
  {
    label: 'Esquema elétrico iPhone',
    query: 'esquema eletrico boardview iphone',
    description: 'Referências de trilhas, bobinas e linhas de energia.',
  },
  {
    label: 'Códigos de erro restauração',
    query: 'codigos erro itunes 3utools iphone',
    description: 'Listas de falhas de restauração e causas de placa.',
  },
];

export const BUILTIN_TECH_GUIDES: TechGuideArticle[] = [
  {
    id: 'guia-chaves-pontas',
    title: 'Guia de Chaves e Pontas para iPhone',
    summary:
      'Referência rápida das 4 pontas usadas nos iPhones (P2, Y000, PH000 e Standoff) e cuidados para não espanar cabeças.',
    category: 'parafusos',
    readTimeMin: 3,
    appliesTo: 'iPhone 8 / SE até 16 Pro Max',
    sections: [
      {
        heading: 'Pontas essenciais na bancada',
        table: {
          headers: ['Chave', 'Medida', 'Onde aparece', 'Cuidado principal'],
          rows: [
            ['Pentalobe P2', '0.8 mm', '2 parafusos externos inferiores (ao lado do conector)', 'Manter a chave perpendicular e bem encaixada'],
            ['Tri-point Y000', '0.6 mm', 'Maioria das blindagens internas (bateria, display, sensor)', 'Cabeça delicada — evitar excesso de torque'],
            ['Phillips PH000', '1.2–1.5 mm', 'Taptic Engine, alto-falante, placa lógica, módulos de câmera', 'Usar ponta imantada exceto em parafusos inox'],
            ['Standoff', 'Fenda / Bucha', 'Fixação da placa lógica ao chassi', 'Chave própria evita danificar a rosca interna'],
          ],
        },
      },
      {
        heading: 'Regra para não espanar parafuso',
        bullets: [
          'Aplique pressão axial leve (para baixo) antes de girar — a ponta não pode escorregar.',
          'Se o parafuso resistir por trava-rosca azul de fábrica, aqueça levemente a área ou teste chave com ponta nova.',
          'Nunca reutilize uma ponta desgastada: uma ponta gasta espana vários parafusos seguidos na mesma semana.',
        ],
      },
    ],
  },
  {
    id: 'prevencao-lsd',
    title: 'Prevenção de LSD (Dano por Parafuso Longo)',
    summary:
      'Como evitar que um parafuso mais longo perfure a placa lógica e cause perda de imagem, backlight, touch ou boot loop.',
    category: 'parafusos',
    readTimeMin: 4,
    appliesTo: 'Principalmente iPhone 8, X, XR, XS, 11, 11 Pro, 12–14 Pro',
    sections: [
      {
        heading: 'O que é LSD (Long Screw Damage)',
        body: 'Algumas blindagens internas possuem parafusos de aparência idêntica na cabeça, mas com comprimentos diferentes (por exemplo 1.1 mm ao lado de 2.2 mm ou 3.1 mm). Colocar o parafuso longo no furo raso atravessa a base da rosca e rompe trilhas internas da placa lógica.',
        warning:
          'Se sentir resistência extra ao apertar um parafuso de blindagem, pare imediatamente e meça o comprimento com paquímetro.',
      },
      {
        heading: 'Pontos mais críticos por família',
        table: {
          headers: ['Modelo', 'Blindagem crítica', 'Comprimentos misturados'],
          rows: [
            ['iPhone 8 / SE 2-3', 'Blindagem inferior (bateria)', '1.3 mm e 2.8 mm'],
            ['iPhone X', 'Blindagem vertical única', '1.1 mm, 3.1 mm e 3.7 mm'],
            ['iPhone XR / XS', 'Blindagem superior do display', '1.1 mm e 2.6–2.7 mm'],
            ['iPhone 11 / 11 Pro', 'Blindagem superior do display', '1.1 mm, 2.2–2.5 mm e 3.1 mm'],
            ['iPhone 12 / 13 / Pro', 'Blindagem bateria / display (esq.)', '1.1 mm, 1.3 mm e 1.7–2.2 mm'],
            ['iPhone 14 Pro / Max', 'Blindagem display / bateria', '1.1 mm, 1.3 mm, 1.6 mm e 1.9 mm'],
          ],
        },
      },
      {
        heading: 'Sintomas típicos após erro de parafuso',
        bullets: [
          'Aparelho liga mas fica sem imagem ou sem brilho (backlight apagado).',
          'Tela acende mas o touch não responde ou trava parcialmente.',
          'Reinício em loop com tela azul/vermelha ou falha na leitura de câmera/Face ID.',
        ],
      },
    ],
  },
  {
    id: 'direcao-abertura-modelos',
    title: 'Direção de Abertura e Arquitetura por Modelo',
    summary:
      'Consulta rápida para saber se a tela abre para a esquerda ou direita, quais têm dupla abertura e qual conector usam.',
    category: 'vedacao',
    readTimeMin: 3,
    appliesTo: 'iPhone 8 até iPhone 16 Pro Max',
    sections: [
      {
        heading: 'Tabela comparativa de chassi',
        table: {
          headers: ['Modelo', 'Tela abre para', 'Dupla abertura?', 'Conector', 'Topo'],
          rows: [
            ['iPhone 8 / SE 2-3', 'Direita', 'Não', 'Lightning', 'Botão Home'],
            ['iPhone X / XR / XS', 'Direita', 'Não', 'Lightning', 'Notch largo'],
            ['iPhone 11 / 11 Pro', 'Direita', 'Não', 'Lightning', 'Notch largo'],
            ['iPhone 12 / 12 Pro', 'Esquerda', 'Não', 'Lightning', 'Notch largo'],
            ['iPhone 13 / 13 Pro', 'Esquerda', 'Não', 'Lightning', 'Notch menor'],
            ['iPhone 14 / 14 Plus', 'Esquerda', 'Sim (frente + trás)', 'Lightning', 'Notch menor'],
            ['iPhone 14 Pro / Max', 'Esquerda', 'Não', 'Lightning', 'Dynamic Island'],
            ['iPhone 15 / 15 Pro', 'Esquerda', 'Sim (frente + trás)', 'USB-C', 'Dynamic Island'],
            ['iPhone 16 / 16 Pro', 'Esquerda', 'Sim (frente + trás)', 'USB-C', 'Dynamic Island'],
          ],
        },
      },
      {
        heading: 'Cuidados na vedação e no fechamento',
        bullets: [
          'Limpe completamente os resíduos de cola antiga antes de aplicar nova vedação resistente à água.',
          'Não pressione o centro da tela para encaixar — apoie sempre nas bordas laterais.',
          'Teste tela, touch, câmeras, microfones, True Tone e Face ID antes de colocar os P2 inferiores.',
        ],
      },
    ],
  },
  {
    id: 'cuidados-faceid-truetone',
    title: 'Cuidados com Face ID, True Tone e Sensores',
    summary:
      'O que não pode ser danificado durante troca de tela ou limpeza e como preservar os recursos biométricos.',
    category: 'tela_faceid',
    readTimeMin: 3,
    appliesTo: 'Todos os iPhones com Face ID (X até 16 Pro Max)',
    sections: [
      {
        heading: 'Componentes sensíveis ao calor e ao álcool',
        bullets: [
          'Evite aplicar álcool isopropílico diretamente sobre a grade do auricular e o Flood Illuminator — pode manchar a lente ou oxidar o sensor.',
          'No iPhone X, XS, XR, 11 e 12, o flex superior fica preso na tela. Abra no máximo 90° e transfira com paciência.',
          'A partir do iPhone 13, o auricular fica no chassi, restando na tela apenas o flex do sensor de proximidade/luz ambiente.',
        ],
      },
      {
        heading: 'Checklist de conferência pós-troca de tela',
        bullets: [
          'Testar cadastro/desbloqueio do Face ID.',
          'Testar sensor de proximidade em chamada ou áudio de WhatsApp.',
          'Conferir brilho automático e True Tone (quando aplicável ao reparo).',
          'Testar câmera frontal e áudio do auricular.',
        ],
      },
    ],
  },
  {
    id: 'seguranca-bateria',
    title: 'Segurança na Troca de Bateria e Adesivos',
    summary:
      'Boas práticas para desconectar energia primeiro, remover tiras adesivas sem perfurar a célula e lidar com novos chassi 15/16.',
    category: 'bateria',
    readTimeMin: 3,
    appliesTo: 'Todos os iPhones',
    sections: [
      {
        heading: 'Sequência segura de trabalho',
        bullets: [
          'Desligue o aparelho antes de abrir.',
          'A primeira blindagem interna a sair é sempre a da bateria — desconecte a bateria com espátula plástica antes de mexer no display ou câmeras.',
          'Nunca use pinça ou espátula metálica para levantar conector de bateria (risco de curto nos filtros e PMIC).',
        ],
      },
      {
        heading: 'Remoção de adesivos',
        bullets: [
          'Puxe as tiras em ângulo baixo (~20°–30°), bem rente ao chassi, para não arrebentar.',
          'Se uma tira quebrar, use poucas gotas de álcool isopropílico apenas nas bordas inferiores e espátula plástica larga sem ponta cortante.',
          'Nos modelos iPhone 16 / 16 Plus existe adesivo de liberação elétrica por baixa voltagem; no 16 Pro a bateria tem carcaça metálica — nunca dobre ou perfure.',
        ],
      },
    ],
  },
  {
    id: 'codigos-erro-restauracao',
    title: 'Códigos de Erro de Restauração (Finder / iTunes / 3uTools)',
    summary:
      'Consulta rápida dos códigos mais comuns na assistência e onde investigar primeiro no hardware.',
    category: 'diagnostico',
    readTimeMin: 4,
    appliesTo: 'Todos os iPhones',
    sections: [
      {
        heading: 'Principais códigos e causas prováveis',
        table: {
          headers: ['Código', 'Ponto de investigação inicial', 'Observação'],
          rows: [
            ['4013', 'Flex do auricular/prox, câmera frontal ou placa (I2C / NAND)', 'Teste restaurar com flex frontal desconectado'],
            ['4014', 'RAM/CPU, curto em linha principal ou cabo USB instável', 'Confirme sempre com cabo original e porta direta'],
            ['9', 'NAND Flash, linha de energia da NAND ou queda severa', 'Comum após impacto ou oxidação'],
            ['14', 'Memória cheia / NAND / arquivo de firmware corrompido', 'Verifique espaço antes de atualizar'],
            ['56', 'Chip NFC ou barramento relacionado', 'Comum após dano físico ou reparo na traseira'],
            ['4005', 'Desconexão durante flash / bateria zerada ou cabo', 'Teste bateria carregada e outro cabo/PC'],
            ['1 / -1', 'Baseband / alimentação da rádio frequência', 'Frequente em aparelho sem serviço ou pós-queda'],
          ],
        },
      },
    ],
  },
  {
    id: 'fluxo-bancada-manta',
    title: 'Rotina de Bancada para Não Perder Parafusos',
    summary:
      'Passo a passo simples para manter agilidade mesmo atendendo vários iPhones diferentes no mesmo dia.',
    category: 'bancada',
    readTimeMin: 2,
    appliesTo: 'Toda a assistência',
    sections: [
      {
        heading: '5 hábitos que eliminam retrabalho',
        bullets: [
          'Use uma manta magnética separada por OS (identifique com etiqueta da OS gerada no sistema).',
          'Tire 1 foto nítida das blindagens antes de soltar os parafusos — ajuda a identificar imediatamente se faltou algo na entrada.',
          'Marque cada parafuso na aba Mapa de Parafusos deste app em modo "Desmontar", e confira em modo "Montar" ao fechar.',
          'Guarde parafusos não magnéticos (aço inox) em um compartimento separado para não caírem da ponta da chave.',
          'Ao terminar o dia, não misture sobras de aparelhos antigos com o kit de reposição.',
        ],
      },
    ],
  },
];

export function detectArticleSource(url: string): SavedExternalArticle['source'] {
  const lower = url.toLowerCase();
  if (lower.includes('scribd.com')) return 'Scribd';
  if (lower.includes('ifixit.com')) return 'iFixit';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.endsWith('.pdf') || lower.includes('.pdf?')) return 'PDF';
  return 'Outro';
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
