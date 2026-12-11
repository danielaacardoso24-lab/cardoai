import { createFileRoute } from '@tanstack/react-router';
import { LegalScreen } from '../components/cardo/secondary-screens';
export const Route = createFileRoute('/termos')({ head: () => ({ meta: [{ title: 'Termos da prévia — Cardo.AI' }, { name: 'description', content: 'Cardo.AI — Sua inteligência. Sem limites. Prévia da Etapa 1.' }, { property: 'og:title', content: 'Termos da prévia — Cardo.AI' }, { property: 'og:description', content: 'Sua inteligência. Sem limites.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }), component: Page });
function Page() { return <LegalScreen privacy={false}/>; }
