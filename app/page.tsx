import Link from "next/link";

import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";

export default function Home() {
  return (
    <div className="marketing-page">
      <header className="marketing-header">
        <BrandMark />
        <nav aria-label="Navegação do site"><a href="#recursos">Recursos</a><a href="#como-funciona">Como funciona</a><a href="#seguranca">Segurança</a></nav>
        <div><Link className="button ghost" href="/login">Entrar</Link><Link className="button primary" href="/registro">Começar agora<Icon name="arrow" /></Link></div>
      </header>
      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="hero-kicker"><span><Icon name="spark" /></span>Faturação eletrônica integrada à DGII</div>
            <h1>Sua operação fiscal, <em>simples e sob controle.</em></h1>
            <p>Emita faturas, gerencie sequenciais e conecte seus agentes de IA em um único ambiente seguro — preparado para crescer com a sua empresa.</p>
            <div className="hero-actions"><Link className="button primary large" href="/registro">Criar conta gratuita<Icon name="arrow" /></Link><Link className="button secondary large" href="/login">Acessar minha conta</Link></div>
            <div className="hero-trust"><span><Icon name="check" />Sem servidor por cliente</span><span><Icon name="check" />Ambientes isolados</span><span><Icon name="check" />Controle antes de transmitir</span></div>
          </div>
          <div className="hero-visual" aria-label="Prévia do painel FosterFiscal">
            <div className="dashboard-mock">
              <div className="mock-sidebar"><BrandMark compact /><i /><i /><i /><i /><span /></div>
              <div className="mock-content"><div className="mock-top"><span><small>Bom dia, Ana</small><strong>Visão geral</strong></span><i /></div><div className="mock-cards"><article><small>Faturado este mês</small><strong>RD$ 428,500</strong><span>+12.8%</span></article><article><small>Documentos aceitos</small><strong>38</strong><span>100%</span></article><article><small>e-NCF disponíveis</small><strong>172</strong><span>2 faixas</span></article></div><div className="mock-chart"><div><strong>Volume faturado</strong><small>Últimos 6 meses</small></div><svg viewBox="0 0 500 145"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1f8a70" stopOpacity=".28"/><stop offset="1" stopColor="#1f8a70" stopOpacity="0"/></linearGradient></defs><path d="M0 120 C60 110 75 65 130 78 S205 105 250 62 S325 82 365 38 S445 50 500 15 L500 145 L0 145Z" fill="url(#area)"/><path d="M0 120 C60 110 75 65 130 78 S205 105 250 62 S325 82 365 38 S445 50 500 15" fill="none" stroke="#1f8a70" strokeWidth="3"/></svg></div><div className="mock-list"><strong>Documentos recentes</strong><p><span>CL</span><i /><b>Aceito</b></p><p><span>IN</span><i /><b>Aceito</b></p><p><span>ME</span><i /><b>Processando</b></p></div></div>
            </div>
            <div className="floating-card security"><span><Icon name="shield" /></span><div><strong>Transmissão segura</strong><small>Certificado digital protegido</small></div></div>
            <div className="floating-card accepted"><span><Icon name="check" /></span><div><strong>Aceita pela DGII</strong><small>E310000000042</small></div></div>
          </div>
        </section>
        <section className="trust-strip"><p>Uma operação fiscal preparada para empresas que valorizam <strong>controle, segurança e agilidade.</strong></p><div><span>e-NCF</span><span>DGII</span><span>API REST</span><span>Agentes de IA</span><span>Multiempresa</span></div></section>
        <section className="feature-section" id="recursos"><div className="section-heading"><span>UM PORTAL. TODO O CONTROLE.</span><h2>Da emissão à aprovação, sem perder nada de vista.</h2><p>O FosterFiscal organiza sua rotina fiscal e entrega a infraestrutura para automatizar com segurança.</p></div><div className="feature-grid">
          <article><span><Icon name="document" /></span><h3>Visão fiscal completa</h3><p>Acompanhe todas as faturas, estados da DGII e valores em um painel claro e atualizado.</p></article>
          <article><span><Icon name="key" /></span><h3>API pronta para agentes</h3><p>Crie tokens com permissões específicas e conecte o ChatGPT ou seu sistema sem compartilhar credenciais fiscais.</p></article>
          <article><span><Icon name="code" /></span><h3>Sequenciais sob controle</h3><p>Cadastre faixas E31 e E34, acompanhe o consumo e evite emitir fora de uma autorização válida.</p></article>
          <article><span><Icon name="palette" /></span><h3>Fatura com a sua marca</h3><p>Personalize cores, logotipo, contatos e notas com visualização fiel antes de salvar.</p></article>
        </div></section>
        <section className="steps-section" id="como-funciona"><div className="section-heading light"><span>COMECE DO JEITO CERTO</span><h2>Uma estrutura, quantos clientes forem necessários.</h2><p>Cada empresa tem dados, sequências, certificados e tokens isolados no mesmo sistema.</p></div><div className="steps"><article><b>01</b><h3>Crie sua conta</h3><p>Informe os dados fiscais e ganhe um ambiente exclusivo.</p></article><i /><article><b>02</b><h3>Configure a operação</h3><p>Adicione certificado, faixas autorizadas e aparência.</p></article><i /><article><b>03</b><h3>Conecte e emita</h3><p>Use o portal, a API ou seu próprio agente de IA.</p></article></div></section>
        <section className="security-section" id="seguranca"><div><span className="security-icon"><Icon name="shield" /></span><span className="section-label">SEGURANÇA POR PROJETO</span><h2>Seu certificado nunca precisa chegar ao ChatGPT.</h2><p>Credenciais fiscais ficam cifradas no backend. Agentes recebem apenas tokens revogáveis e permissões mínimas para operar.</p><ul><li><Icon name="check" />Isolamento por empresa em todas as consultas</li><li><Icon name="check" />Tokens armazenados somente como hash</li><li><Icon name="check" />Confirmação explícita antes de transmitir</li></ul></div><div className="security-diagram"><span><Icon name="user" /><small>Seu agente</small></span><i>Token limitado<Icon name="arrow" /></i><span className="diagram-core"><BrandMark compact /><small>FosterFiscal</small></span><i>Certificado protegido<Icon name="arrow" /></i><span><strong>DGII</strong><small>Serviço fiscal</small></span></div></section>
        <section className="cta-section"><span>PRONTO PARA ORGANIZAR SUA OPERAÇÃO?</span><h2>Faturação fiscal sem improviso.</h2><p>Comece com uma base multiempresa preparada para seus clientes, sua equipe e seus agentes.</p><Link className="button light-button large" href="/registro">Criar meu ambiente<Icon name="arrow" /></Link></section>
      </main>
      <footer className="marketing-footer"><BrandMark /><p>Infraestrutura de faturação eletrônica para a República Dominicana.</p><div><Link href="/login">Entrar</Link><Link href="/registro">Criar conta</Link><a href="mailto:suporte@fosterfiscal.com">Suporte</a></div><small>© {new Date().getFullYear()} Fostertech Solutions SRL</small></footer>
    </div>
  );
}
