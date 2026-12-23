import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { RequestForm } from '@/components/request-form'
import { formatPrice } from '@/lib/product-presentation'
import { getDisplaySettings, getStoreSettings } from '@/lib/store-settings'

const pages: Record<string, { title: string; kicker: string; description: string; paragraphs?: string[]; bullets?: string[]; kind?: 'contact' | 'service' | 'quote'; blocked?: boolean }> = {
  serwis: { title: 'Serwis komputerowy', kicker: 'VOLTARISPC / SERVICE', description: 'Opisz problem lub usługę, której potrzebujesz. Przyjmiemy zgłoszenie i wrócimy z informacją o dalszych krokach.', bullets: ['Diagnostyka komputera i laptopa', 'Czyszczenie i wymiana pasty termoprzewodzącej', 'Montaż i wymiana podzespołów', 'Instalacja systemu i sterowników', 'Składanie i testowanie komputera'], kind: 'service' },
  wycena: { title: 'Wycena indywidualna', kicker: 'VOLTARISPC / CUSTOM QUOTE', description: 'Podaj budżet i zastosowanie komputera. Przygotujemy wycenę po sprawdzeniu dostępności i cen.', bullets: ['Gaming i streaming', 'Praca kreatywna i montaż wideo', 'Komputer do pracy i nauki', 'Dopasowanie komputera do budżetu'], kind: 'quote' },
  kontakt: { title: 'Porozmawiajmy o Twoim zestawie.', kicker: 'VOLTARISPC / KONTAKT', description: 'Wyślij wiadomość — odpowiemy w sprawie sprzętu, wyceny lub serwisu.', kind: 'contact', paragraphs: ['Dane firmy, adres i godziny otwarcia zostaną uzupełnione przed uruchomieniem sprzedaży.'] },
  faq: { title: 'Masz pytanie?', kicker: 'VOLTARISPC / FAQ', description: 'Odpowiedzi na najczęstsze pytania o komputery, montaż i sklep.', paragraphs: ['Jak wybrać komputer? Sprawdź dostępne gotowe zestawy albo wyślij zapytanie o indywidualną wycenę.', 'Czy składacie komputery? Strona zawiera formularz zgłoszenia serwisowego i wyceny. Warunki, terminy i ceny usługi wymagają indywidualnego potwierdzenia.', 'Ile trwa składanie komputera? Czas realizacji nie jest jeszcze określony — potwierdzimy go razem z wyceną.', 'Czy komputer jest testowany? Proponowany proces obejmuje testy przed wydaniem. Szczegóły usługi należy potwierdzić przy zamówieniu.', 'Jak wygląda gwarancja? Warunki gwarancji będą dostępne po uzupełnieniu dokumentów firmy i warunków producentów.', 'Czy mogę zamówić komputer dopasowany do potrzeb? Opisz oczekiwania w formularzu wyceny, a wrócimy z propozycją.'] },
  'o-nas': { title: 'O VoltarisPC', kicker: 'VOLTARISPC / ABOUT', description: 'POWER YOUR SETUP.', paragraphs: ['VoltarisPC to marka budowana wokół dopasowanych komputerów i czytelnej komunikacji.', 'Miejsce na historię marki, informacje o zespole, adres oraz zdjęcia stanowiska pracy. Szczegóły uzupełnia właściciel przed publikacją serwisu.'] },
  konto: { title: 'Strefa klienta', kicker: 'VOLTARISPC / ACCOUNT', description: 'Historia zamówień, zapisane konfiguracje i adresy dostawy będą dostępne po uruchomieniu bezpiecznej rejestracji oraz logowania.', paragraphs: ['Logowanie nie jest jeszcze aktywne. Nie wprowadzaj tutaj hasła — konto klienta nie zostało skonfigurowane.'] },
  admin: { title: 'Panel administracyjny', kicker: 'VOLTARISPC / ADMIN', description: 'Panel jest niedostępny, dopóki nie zostanie skonfigurowane bezpieczne logowanie i uprawnienia administratora.', paragraphs: ['Żadne dane administracyjne nie są udostępniane w tym podglądzie. Dostęp zostanie włączony po konfiguracji autoryzacji i przypisaniu roli administratora.'], blocked: true },
  zamowienie: { title: 'Zamówienie', kicker: 'VOLTARISPC / CHECKOUT', description: 'Proces składania zamówień nie jest aktywny.', paragraphs: ['Operator płatności, podatki, dostawa, weryfikacja cen i zapis zamówienia muszą zostać skonfigurowane przed przyjmowaniem płatności. Skontaktuj się z nami, aby uzyskać wycenę.'], kind: 'contact' },
  zestawy: { title: 'Gotowe zestawy', kicker: 'VOLTARISPC / SYSTEMS', description: 'Katalog zestawów jest w przygotowaniu. Skontaktuj się z nami, aby uzyskać indywidualną wycenę.', paragraphs: ['Ceny, konfiguracje oraz dostępność gotowych komputerów muszą zostać potwierdzone.'] },
  regulamin: { title: 'Regulamin sklepu', kicker: 'DOKUMENTY / 01', description: 'Szablon do uzupełnienia i weryfikacji prawnej przed rozpoczęciem sprzedaży.', paragraphs: ['[Uzupełnij dane sprzedawcy, zasady składania zamówień, płatności, dostawy, reklamacji i odstąpienia od umowy. Dokument nie stanowi porady prawnej.]'] },
  'polityka-prywatnosci': { title: 'Polityka prywatności', kicker: 'DOKUMENTY / 02', description: 'Szablon do uzupełnienia i weryfikacji prawnej.', paragraphs: ['[Uzupełnij dane administratora, podstawy i cele przetwarzania, okresy przechowywania, odbiorców danych, prawa osób oraz dane kontaktowe inspektora — jeśli został wyznaczony.]'] },
  'polityka-cookies': { title: 'Polityka cookies', kicker: 'DOKUMENTY / 03', description: 'Szablon do uzupełnienia po audycie technologii i skryptów strony.', paragraphs: ['[Opisz używane pliki cookies, ich cele, okresy przechowywania oraz sposób zarządzania zgodami. Zweryfikuj konfigurację analityki przed publikacją.]'] },
  'zwroty-i-reklamacje': { title: 'Zwroty i reklamacje', kicker: 'DOKUMENTY / 04', description: 'Szablon do uzupełnienia i weryfikacji prawnej.', paragraphs: ['[Uzupełnij procedurę odstąpienia, adres zwrotu, terminy, wymagane dane i zasady reklamacji zgodnie z obowiązującym prawem.]'] },
  'dostawa-i-platnosc': { title: 'Dostawa i płatność', kicker: 'DOKUMENTY / 05', description: 'Informacje o dostawie i płatnościach w sklepie.', paragraphs: ['Szczegóły dostawy zostaną potwierdzone podczas składania zamówienia.'] },
  gwarancja: { title: 'Gwarancja', kicker: 'DOKUMENTY / 06', description: 'Warunki gwarancyjne należy uzupełnić przed uruchomieniem sprzedaży.', paragraphs: ['[Uzupełnij warunki gwarancji producentów oraz zasady obsługi gwarancyjnej sprzedawcy.]'] },
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; return { title: `${pages[slug]?.title ?? 'VoltarisPC'} — VoltarisPC`, description: pages[slug]?.description ?? 'VoltarisPC — POWER YOUR SETUP.' } }
export default async function InfoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const page = pages[slug]
  if (!page) notFound()
  let settingsAvailable = true
  const settings = await getStoreSettings().catch(async () => {
    settingsAvailable = false
    return getDisplaySettings()
  })
  const documents: Record<string, string> = {
    regulamin: settings.terms_text, 'polityka-prywatnosci': settings.privacy_text,
    'polityka-cookies': settings.cookies_text, 'zwroty-i-reklamacje': settings.returns_text,
    gwarancja: settings.warranty_text,
  }
  const document = documents[slug]
  let paragraphs = document ? document.split(/\n+/).map((text) => text.trim()).filter(Boolean) : page.paragraphs
  let description = document ? 'Aktualne informacje i zasady sklepu.' : page.description
  if (slug === 'kontakt' && (settings.company_details || settings.contact_email || settings.contact_phone)) {
    paragraphs = [settings.company_name, ...settings.company_details.split('\n'), settings.contact_email ? `E-mail: ${settings.contact_email}` : '', settings.contact_phone ? `Telefon: ${settings.contact_phone}` : ''].filter(Boolean)
  }
  if (slug === 'dostawa-i-platnosc') {
    paragraphs = settingsAvailable ? [
      settings.shipping_description,
      `Koszt dostawy: ${settings.delivery_cost_cents ? formatPrice(settings.delivery_cost_cents) : 'bezpłatna'}.`,
      settings.payment_description,
      settings.stripe_enabled ? 'Płatności online obsługuje Stripe.' : 'Przyjmowanie nowych płatności online jest obecnie wyłączone.',
    ].filter(Boolean) : ['Informacje o koszcie dostawy i płatnościach są chwilowo niedostępne.']
    description = 'Informacje o dostawie i płatnościach w sklepie.'
  }
  return <div className="inner-page info-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>{page.title}</div><section className="info-hero"><div className="section-kicker">{page.kicker}</div><h1>{page.title}</h1><p>{description}</p></section>{page.blocked && <div className="config-notice"><ShieldCheck size={17}/><span>Odmowa dostępu domyślna — panel nie udostępnia danych ani operacji administratora.</span></div>}{page.bullets && <div className="info-bullets">{page.bullets.map((item, index) => <div key={item}><span>0{index + 1}</span><b>{item}</b><ArrowRight size={16}/></div>)}</div>}{paragraphs && <div className="info-copy">{paragraphs.map((paragraph, index) => <p key={`${index}-${paragraph.slice(0, 20)}`}>{paragraph}</p>)}</div>}{page.kind && <section className="form-section"><div className="section-kicker">{page.kind === 'quote' ? 'OPISZ SWÓJ ZESTAW' : page.kind === 'service' ? 'ZGŁOSZENIE SERWISOWE' : 'FORMULARZ KONTAKTOWY'}</div><h2>{page.kind === 'quote' ? 'Opowiedz nam, czego potrzebujesz.' : page.kind === 'service' ? 'Jak możemy pomóc?' : 'Napisz do nas.'}</h2><RequestForm kind={page.kind}/></section>}<div className="info-bottom-link"><span>VOLTARISPC / POWER YOUR SETUP.</span><Link href="/komputery">Zobacz komputery <ArrowRight size={15}/></Link></div></div>
}
