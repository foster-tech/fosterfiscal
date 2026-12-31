import { ManagementPreview } from "@/components/management-preview";
import { Plans } from "@/components/plans";
import { InvoiceExample } from "@/components/invoice-example";
import Link from "next/link";

import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";

export default function Home() {
  return (
    <div className="marketing-page">
      <header className="marketing-header">
        <BrandMark />
        <nav aria-label="Navegación del sitio">
          <a href="#recursos">Funciones</a>
          <a href="#como-funciona">Cómo funciona</a>
          <a href="#seguranca">Seguridad</a>
          <a href="#precios">Precios</a>
        </nav>
        <div>
          <Link className="button ghost" href="/login">
            Iniciar sesión
          </Link>
          <Link className="button primary" href="/registro">
            Crear cuenta
            <Icon name="arrow" />
          </Link>
        </div>
      </header>
      <main>
        <section className="intro">
          <h1>
            Tú lo dices.
            <br />
            <span>La IA prepara.</span>
          </h1>
          <p>Revisa tu factura y confirma antes de enviarla a la DGII.</p>
          <InvoiceExample />
        </section>
        <div className="product-strip">
          <a href="#como-funciona">
            <Icon name="spark" />
            Facturación con IA
          </a>
          <a href="#recursos">
            <Icon name="box" />
            Gestión y reportes
          </a>
          <a href="#precios">
            <Icon name="layers" />
            Planes y precios
          </a>
        </div>
        <section className="feature-section" id="recursos">
          <div className="section-heading">
            <span>PRÓXIMAMENTE EN FISCAL SIMPLE</span>
            <h2>Clientes, inventario y reportes en un solo lugar.</h2>
            <p>
              Explora los ejemplos para ver cómo organizar tus ventas y preparar
              tus reportes fiscales.
            </p>
          </div>
          <ManagementPreview />
          <div className="feature-grid">
            <article>
              <span>
                <Icon name="document" />
              </span>
              <h3>Visión fiscal completa</h3>
              <p>
                Consulta todas las facturas, los estados de la DGII y los montos
                en un panel claro y actualizado.
              </p>
            </article>
            <article>
              <span>
                <Icon name="key" />
              </span>
              <h3>API lista para agentes</h3>
              <p>
                Crea tokens con permisos específicos y conecta ChatGPT o tu
                sistema sin compartir credenciales fiscales.
              </p>
            </article>
            <article>
              <span>
                <Icon name="code" />
              </span>
              <h3>Secuencias bajo control</h3>
              <p>
                Registra rangos E31 y E34, consulta su consumo y evita emitir
                fuera de una autorización válida.
              </p>
            </article>
            <article>
              <span>
                <Icon name="palette" />
              </span>
              <h3>Facturas con tu marca</h3>
              <p>
                Personaliza colores, logotipo, contactos y notas con una vista
                previa fiel antes de guardar.
              </p>
            </article>
          </div>
        </section>
        <section className="steps-section" id="como-funciona">
          <div className="section-heading light">
            <span>COMIENZA CON UNA BASE SÓLIDA</span>
            <h2>Una sola plataforma para todos los clientes que necesites.</h2>
            <p>
              Cada empresa mantiene aislados sus datos, secuencias, certificados
              y tokens dentro del mismo sistema.
            </p>
          </div>
          <div className="steps">
            <article>
              <b>01</b>
              <h3>Crea tu cuenta</h3>
              <p>Registra los datos fiscales y obtén un entorno exclusivo.</p>
            </article>
            <i />
            <article>
              <b>02</b>
              <h3>Configura la operación</h3>
              <p>
                Agrega el certificado, los rangos autorizados y la identidad
                visual.
              </p>
            </article>
            <i />
            <article>
              <b>03</b>
              <h3>Conecta y emite</h3>
              <p>Usa el portal, la API o tu propio agente de IA.</p>
            </article>
          </div>
        </section>
        <section className="security-section" id="seguranca">
          <div>
            <span className="security-icon">
              <Icon name="shield" />
            </span>
            <span className="section-label">SEGURIDAD DESDE EL DISEÑO</span>
            <h2>Tu certificado nunca tiene que llegar a ChatGPT.</h2>
            <p>
              Las credenciales fiscales permanecen cifradas en el backend. Los
              agentes reciben únicamente tokens revocables y los permisos
              mínimos para operar.
            </p>
            <ul>
              <li>
                <Icon name="check" />
                Aislamiento por empresa en todas las consultas
              </li>
              <li>
                <Icon name="check" />
                Tokens almacenados únicamente como hash
              </li>
              <li>
                <Icon name="check" />
                Confirmación explícita antes de transmitir
              </li>
            </ul>
          </div>
          <div className="security-diagram">
            <span>
              <Icon name="user" />
              <small>Tu agente</small>
            </span>
            <i>
              Token limitado
              <Icon name="arrow" />
            </i>
            <span className="diagram-core">
              <BrandMark compact />
              <small>Fiscal Simple</small>
            </span>
            <i>
              Certificado protegido
              <Icon name="arrow" />
            </i>
            <span>
              <strong>DGII</strong>
              <small>Servicio fiscal</small>
            </span>
          </div>
        </section>
        <Plans />
        <section className="cta-section">
          <span>¿LISTO PARA ORGANIZAR TU OPERACIÓN?</span>
          <h2>Facturación fiscal sin improvisaciones.</h2>
          <p>
            Comienza con una plataforma multiempresa preparada para tus
            clientes, tu equipo y tus agentes.
          </p>
          <Link className="button light-button large" href="/registro">
            Crear cuenta gratis
            <Icon name="arrow" />
          </Link>
        </section>
      </main>
      <footer className="marketing-footer">
        <BrandMark />
        <p>
          Infraestructura de facturación electrónica para la República
          Dominicana.
        </p>
        <div>
          <a href="#precios">Precios</a>
          <Link href="/login">Iniciar sesión</Link>
          <Link href="/registro">Crear cuenta</Link>
          <a href="mailto:suporte@fosterfiscal.com">Soporte</a>
        </div>
        <small>© {new Date().getFullYear()} Fostertech Solutions SRL</small>
      </footer>
    </div>
  );
}
