import Link from "next/link";

import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";

export default function Home() {
  return (
    <div className="marketing-page">
      <header className="marketing-header">
        <BrandMark />
        <nav aria-label="Navegación del sitio"><a href="#recursos">Recursos</a><a href="#como-funciona">Cómo funciona</a><a href="#seguranca">Seguridad</a></nav>
        <div><Link className="button ghost" href="/login">Iniciar sesión</Link><Link className="button primary" href="/registro">Comenzar ahora<Icon name="arrow" /></Link></div>
      </header>
      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="hero-kicker"><span><Icon name="spark" /></span>Facturación electrónica integrada con la DGII</div>
            <h1>Tu operación fiscal, <em>simple y bajo control.</em></h1>
            <p>Emite facturas, administra secuencias y conecta tus agentes de IA en un único entorno seguro, preparado para crecer con tu empresa.</p>
            <div className="hero-actions"><Link className="button primary large" href="/registro">Crear cuenta gratis<Icon name="arrow" /></Link><Link className="button secondary large" href="/login">Acceder a mi cuenta</Link></div>
            <div className="hero-trust"><span><Icon name="check" />Sin un servidor por cliente</span><span><Icon name="check" />Entornos aislados</span><span><Icon name="check" />Control antes de transmitir</span></div>
          </div>
          <div className="hero-visual" aria-label="Vista previa del panel FosterFiscal">
            <div className="dashboard-mock">
              <div className="mock-sidebar"><BrandMark compact /><i /><i /><i /><i /><span /></div>
              <div className="mock-content"><div className="mock-top"><span><small>Buenos días, Ana</small><strong>Resumen</strong></span><i /></div><div className="mock-cards"><article><small>Facturado este mes</small><strong>RD$ 428,500</strong><span>+12.8%</span></article><article><small>Documentos aceptados</small><strong>38</strong><span>100%</span></article><article><small>e-NCF disponibles</small><strong>172</strong><span>2 rangos</span></article></div><div className="mock-chart"><div><strong>Volumen facturado</strong><small>Últimos 6 meses</small></div><svg viewBox="0 0 500 145"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1f8a70" stopOpacity=".28"/><stop offset="1" stopColor="#1f8a70" stopOpacity="0"/></linearGradient></defs><path d="M0 120 C60 110 75 65 130 78 S205 105 250 62 S325 82 365 38 S445 50 500 15 L500 145 L0 145Z" fill="url(#area)"/><path d="M0 120 C60 110 75 65 130 78 S205 105 250 62 S325 82 365 38 S445 50 500 15" fill="none" stroke="#1f8a70" strokeWidth="3"/></svg></div><div className="mock-list"><strong>Documentos recientes</strong><p><span>CL</span><i /><b>Aceptado</b></p><p><span>IN</span><i /><b>Aceptado</b></p><p><span>ME</span><i /><b>En proceso</b></p></div></div>
            </div>
            <div className="floating-card security"><span><Icon name="shield" /></span><div><strong>Transmisión segura</strong><small>Certificado digital protegido</small></div></div>
            <div className="floating-card accepted"><span><Icon name="check" /></span><div><strong>Aceptada por la DGII</strong><small>E310000000042</small></div></div>
          </div>
        </section>
        <section className="trust-strip"><p>Una operación fiscal preparada para empresas que valoran el <strong>control, la seguridad y la agilidad.</strong></p><div><span>e-NCF</span><span>DGII</span><span>API REST</span><span>Agentes de IA</span><span>Multiempresa</span></div></section>
        <section className="feature-section" id="recursos"><div className="section-heading"><span>UN PORTAL. TODO EL CONTROL.</span><h2>De la emisión a la aprobación, sin perder nada de vista.</h2><p>FosterFiscal organiza tu gestión fiscal y aporta la infraestructura necesaria para automatizarla con seguridad.</p></div><div className="feature-grid">
          <article><span><Icon name="document" /></span><h3>Visión fiscal completa</h3><p>Consulta todas las facturas, los estados de la DGII y los montos en un panel claro y actualizado.</p></article>
          <article><span><Icon name="key" /></span><h3>API lista para agentes</h3><p>Crea tokens con permisos específicos y conecta ChatGPT o tu sistema sin compartir credenciales fiscales.</p></article>
          <article><span><Icon name="code" /></span><h3>Secuencias bajo control</h3><p>Registra rangos E31 y E34, consulta su consumo y evita emitir fuera de una autorización válida.</p></article>
          <article><span><Icon name="palette" /></span><h3>Facturas con tu marca</h3><p>Personaliza colores, logotipo, contactos y notas con una vista previa fiel antes de guardar.</p></article>
        </div></section>
        <section className="steps-section" id="como-funciona"><div className="section-heading light"><span>COMIENZA CON UNA BASE SÓLIDA</span><h2>Una sola plataforma para todos los clientes que necesites.</h2><p>Cada empresa mantiene aislados sus datos, secuencias, certificados y tokens dentro del mismo sistema.</p></div><div className="steps"><article><b>01</b><h3>Crea tu cuenta</h3><p>Registra los datos fiscales y obtén un entorno exclusivo.</p></article><i /><article><b>02</b><h3>Configura la operación</h3><p>Agrega el certificado, los rangos autorizados y la identidad visual.</p></article><i /><article><b>03</b><h3>Conecta y emite</h3><p>Usa el portal, la API o tu propio agente de IA.</p></article></div></section>
        <section className="security-section" id="seguranca"><div><span className="security-icon"><Icon name="shield" /></span><span className="section-label">SEGURIDAD DESDE EL DISEÑO</span><h2>Tu certificado nunca tiene que llegar a ChatGPT.</h2><p>Las credenciales fiscales permanecen cifradas en el backend. Los agentes reciben únicamente tokens revocables y los permisos mínimos para operar.</p><ul><li><Icon name="check" />Aislamiento por empresa en todas las consultas</li><li><Icon name="check" />Tokens almacenados únicamente como hash</li><li><Icon name="check" />Confirmación explícita antes de transmitir</li></ul></div><div className="security-diagram"><span><Icon name="user" /><small>Tu agente</small></span><i>Token limitado<Icon name="arrow" /></i><span className="diagram-core"><BrandMark compact /><small>FosterFiscal</small></span><i>Certificado protegido<Icon name="arrow" /></i><span><strong>DGII</strong><small>Servicio fiscal</small></span></div></section>
        <section className="cta-section"><span>¿LISTO PARA ORGANIZAR TU OPERACIÓN?</span><h2>Facturación fiscal sin improvisaciones.</h2><p>Comienza con una plataforma multiempresa preparada para tus clientes, tu equipo y tus agentes.</p><Link className="button light-button large" href="/registro">Crear mi entorno<Icon name="arrow" /></Link></section>
      </main>
      <footer className="marketing-footer"><BrandMark /><p>Infraestructura de facturación electrónica para la República Dominicana.</p><div><Link href="/login">Iniciar sesión</Link><Link href="/registro">Crear cuenta</Link><a href="mailto:suporte@fosterfiscal.com">Soporte</a></div><small>© {new Date().getFullYear()} Fostertech Solutions SRL</small></footer>
    </div>
  );
}
