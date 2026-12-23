'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { Activity, ArrowDown, ArrowRight, Check, CheckCircle2, CircleHelp, Cpu, Gamepad2, Gauge, Laptop, Layers3, Monitor, MousePointer2, PhoneCall, ShieldCheck, Sparkles, Thermometer, Video, Volume2, Wifi, type LucideIcon } from 'lucide-react'
import { formatPrice } from '@/lib/product-presentation'
import { optimizationCategories, optimizationConsent, optimizationGames, optimizationPriorities, type OptimizationCategoryKey, type OptimizationComputer, type OptimizationGameKey, type OptimizationPackage, type OptimizationPackageCode, type OptimizationPriorityKey } from '@/lib/optimization'
import styles from '@/app/optymalizacja-pc/optimization.module.css'

const categoryIcons: Record<OptimizationCategoryKey, LucideIcon> = {
  gaming: Gamepad2, windows: Monitor, performance: Cpu, inputLag: MousePointer2, fpsStability: Activity,
  temperatures: Thermometer, internet: Wifi, streaming: Video, laptop: Laptop, comprehensive: Layers3,
}
const priorityIcons: Record<OptimizationPriorityKey, LucideIcon> = {
  fps: Gauge, inputLag: MousePointer2, fpsStability: Activity, windows: Monitor, temperatures: Thermometer,
  quiet: Volume2, systemStability: ShieldCheck, graphics: Sparkles, internet: Wifi, streaming: Video,
}
const initialPriorities: Record<OptimizationPriorityKey, number> = {
  fps: 50, inputLag: 50, fpsStability: 50, windows: 50, temperatures: 50,
  quiet: 50, systemStability: 50, graphics: 50, internet: 50, streaming: 50,
}
type ComputerDraft = Omit<OptimizationComputer, 'deviceType'> & { deviceType: '' | 'desktop' | 'laptop' }
const initialComputer: ComputerDraft = { unknownHardware: false, cpu: '', gpu: '', ram: '', os: '', resolution: '', refreshRate: '', deviceType: '', fps: '', problems: '', details: '' }
const initialContact = { name: '', phone: '', email: '', preferredTime: '', message: '' }

function SectionHeading({ number, eyebrow, title, description }: { number: string; eyebrow: string; title: string; description: string }) {
  return <div className={styles.sectionHeading}><div><span className={styles.sectionNumber}>{number} / {eyebrow}</span><h2>{title}</h2><p>{description}</p></div><span className={styles.sectionDivider}/></div>
}

function displayPrice(price: number | null) {
  return price === null ? 'Cena do ustalenia' : formatPrice(price)
}

export function OptimizationForm({ packages, accepting, notice }: { packages: OptimizationPackage[]; accepting: boolean; notice: string }) {
  const [categories, setCategories] = useState<OptimizationCategoryKey[]>([])
  const [priorities, setPriorities] = useState(initialPriorities)
  const [games, setGames] = useState<OptimizationGameKey[]>([])
  const [otherGame, setOtherGame] = useState('')
  const [computer, setComputer] = useState(initialComputer)
  const [packageCode, setPackageCode] = useState<OptimizationPackageCode | 'advice' | ''>('')
  const [contact, setContact] = useState(initialContact)
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('')
  const [token, setToken] = useState('')
  const [tokenState, setTokenState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [tokenError, setTokenError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState('')
  const preparing = useRef(false)
  const submission = useRef<{ key: string; fingerprint: string } | null>(null)
  const selectedPackage = packages.find((item) => item.code === packageCode)
  const chartKeys: OptimizationPriorityKey[] = ['fps', 'inputLag', 'fpsStability', 'temperatures', 'internet', 'streaming']

  const prepareToken = useCallback(async () => {
    if (!accepting || preparing.current) return
    preparing.current = true
    setTokenState('loading')
    setTokenError('')
    try {
      const response = await fetch('/api/optimization/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const result: unknown = await response.json()
      if (!response.ok || !result || typeof result !== 'object' || !('token' in result) || typeof result.token !== 'string') {
        throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się przygotować formularza.')
      }
      setToken(result.token)
      setTokenState('ready')
    } catch (caught) {
      setTokenState('error')
      setTokenError(caught instanceof Error ? caught.message : 'Nie udało się przygotować formularza.')
    } finally {
      preparing.current = false
    }
  }, [accepting])

  useEffect(() => {
    if (success) document.getElementById('optimization-success')?.focus()
  }, [success])

  const toggleCategory = (key: OptimizationCategoryKey) => setCategories((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key])
  const toggleGame = (key: OptimizationGameKey) => setGames((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key])
  const updateComputer = <K extends keyof ComputerDraft>(key: K, value: ComputerDraft[K]) => setComputer((current) => ({ ...current, [key]: value }))
  const updateContact = <K extends keyof typeof initialContact>(key: K, value: string) => setContact((current) => ({ ...current, [key]: value }))

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (!categories.length) {
      setError('Wybierz co najmniej jeden rodzaj optymalizacji.')
      document.getElementById('optimization-categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (!packageCode || !computer.deviceType) {
      setError('Wybierz rodzaj komputera i pakiet lub poproś o kontakt.')
      return
    }
    if (!token) {
      setError('Przygotuj sesję formularza, a następnie spróbuj ponownie.')
      await prepareToken()
      return
    }
    if (!globalThis.crypto?.randomUUID) {
      setError('Formularz wymaga bezpiecznego połączenia HTTPS i aktualnej przeglądarki.')
      return
    }
    const payload = {
      categories, priorities, games, otherGame: games.includes('other') ? otherGame : '',
      computer: { ...computer, ...(computer.unknownHardware ? { cpu: '', gpu: '', ram: '' } : {}) },
      packageCode, packageVersion: selectedPackage?.version ?? '', contact, consent, website,
    }
    const fingerprint = JSON.stringify(payload)
    if (!submission.current || submission.current.fingerprint !== fingerprint) submission.current = { key: crypto.randomUUID(), fingerprint }
    setBusy(true)
    try {
      const response = await fetch('/api/optimization/requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, token, idempotencyKey: submission.current.key }),
      })
      const result: unknown = await response.json()
      if (!response.ok) {
        if (result && typeof result === 'object' && 'code' in result && result.code === 'token_expired') {
          setToken('')
          void prepareToken()
        }
        if (result && typeof result === 'object' && 'code' in result && result.code === 'idempotency_conflict') submission.current = null
        throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się wysłać zgłoszenia.')
      }
      if (!result || typeof result !== 'object' || !('number' in result) || typeof result.number !== 'string') throw new Error('Nie udało się potwierdzić numeru zgłoszenia. Spróbuj ponownie.')
      setSuccess(result.number)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się wysłać zgłoszenia. Spróbuj ponownie.')
    } finally {
      setBusy(false)
    }
  }

  if (success) return <div className={styles.successPage}><div className={styles.successCard} id="optimization-success" tabIndex={-1} role="status"><CheckCircle2 size={38}/><span className="section-kicker">ZGŁOSZENIE PRZYJĘTE</span><h1>Dziękujemy za zgłoszenie!</h1><p>Zespół VoltarisPC skontaktuje się z Tobą telefonicznie, aby ustalić szczegóły optymalizacji.</p><div className={styles.successNumber}><span>NUMER ZGŁOSZENIA</span><strong>{success}</strong><small>Zapisz numer — pomoże nam odnaleźć Twoje zgłoszenie.</small></div><Link className="button-primary" href="/">Wróć do strony głównej <ArrowRight size={15}/></Link></div></div>

  return <div className={styles.page}>
    <section className={styles.hero}>
      <div className={styles.heroGlow}/><div className={styles.heroVisual}><Image src="/images/voltaris-hero.png" alt="" fill priority sizes="(max-width: 760px) 100vw, 55vw"/></div>
      <div className={styles.heroInner}><div className={styles.heroCopy}><span className={styles.heroEyebrow}><span/> VOLTARISPC / PERFORMANCE SERVICE</span><h1>UWOLNIJ PEŁNĄ MOC<br/><em>SWOJEGO KOMPUTERA</em></h1><p>Więcej FPS, mniej opóźnień i płynniejsza rozgrywka. Dopasujemy optymalizację do Twojego sprzętu i oczekiwań.</p><div className={styles.heroActions}><a className="button-primary" href="#optimization-categories">Skonfiguruj optymalizację <ArrowRight size={16}/></a><a href="#optimization-packages" className={styles.heroSecondary}>Zobacz pakiety <ArrowDown size={14}/></a></div><div className={styles.heroProof}><span><ShieldCheck size={15}/> Bez wyłączania zabezpieczeń</span><span><Check size={15}/> Bez płatności online</span></div></div>
        <div className={styles.heroChart} aria-hidden="true"><div className={styles.chartHeader}><span>V / PERFORMANCE PROFILE</span><Activity size={17}/></div><div className={styles.chartBars}>{chartKeys.map((key) => <i key={key} style={{ height: `${Math.max(4, priorities[key])}%` }}/>)}</div><div className={styles.chartFooter}><b>TWÓJ PROFIL PRIORYTETÓW</b><small>WIZUALIZACJA WYBORU · NIE POMIAR FPS</small></div></div>
      </div>
      <div className={styles.heroBottom}><span>01 — INDYWIDUALNY PROFIL</span><span>02 — KONTAKT TELEFONICZNY</span><span>03 — USTALENIE ZAKRESU</span></div>
    </section>
    <div className={styles.content}>
      {notice && <div className={styles.notice}><CircleHelp size={17}/><span>{notice}</span></div>}
      {!accepting && <div className={styles.notice} role="alert"><CircleHelp size={17}/><span>Przyjmowanie zgłoszeń jest chwilowo wyłączone. <Link href="/kontakt">Skontaktuj się z nami.</Link></span></div>}
      <form onSubmit={submit} onFocusCapture={() => { if (tokenState === 'idle') void prepareToken() }} onClickCapture={() => { if (tokenState === 'idle') void prepareToken() }}>
        <section className={styles.section} id="optimization-categories">
          <SectionHeading number="01" eyebrow="WYBIERZ OBSZARY" title="Co chcesz poprawić?" description="Zaznacz wszystkie obszary, które są dla Ciebie ważne. Możesz wybrać kilka."/>
          <div className={styles.categoryGrid}>{optimizationCategories.map((item, index) => {
            const Icon = categoryIcons[item.key]
            const selected = categories.includes(item.key)
            return <button type="button" className={`${styles.categoryCard} ${selected ? styles.selected : ''}`} key={item.key} aria-pressed={selected} onClick={() => toggleCategory(item.key)}><span className={styles.cardTop}><span className={styles.categoryIcon}><Icon size={20}/></span><span className={styles.cardCheck}>{selected ? <Check size={13}/> : String(index + 1).padStart(2, '0')}</span></span><b>{item.label}</b><small>{item.description}</small><span className={styles.cardLine}/></button>
          })}</div>
        </section>
        <section className={`${styles.section} ${styles.prioritySection}`} id="optimization-priorities">
          <SectionHeading number="02" eyebrow="USTAW SWÓJ PROFIL" title="Na czym najbardziej Ci zależy?" description="Przesuń suwaki i pokaż nam, co jest dla Ciebie najważniejsze."/>
          <div className={styles.priorityNotice}><CircleHelp size={17}/><span>Wartości oznaczają Twoje priorytety, a nie gwarantowany wzrost wydajności lub liczby FPS.</span></div>
          <div className={styles.sliderGrid}>{optimizationPriorities.map((item, index) => {
            const Icon = priorityIcons[item.key]
            const value = priorities[item.key]
            return <div className={styles.sliderCard} key={item.key} style={{ '--priority-color': ['#50a5ff', '#72c8ff', '#6b8dff', '#3ec7e8', '#b08cff'][index % 5] } as CSSProperties}><div className={styles.sliderTop}><span><Icon size={17}/><label htmlFor={`priority-${item.key}`}>{item.label}</label></span><output htmlFor={`priority-${item.key}`}>{value}<small>%</small></output></div><input id={`priority-${item.key}`} type="range" min="0" max="100" step="1" value={value} onChange={(event) => setPriorities((current) => ({ ...current, [item.key]: Number(event.target.value) }))} style={{ '--priority-value': `${value}%` } as CSSProperties}/><div className={styles.sliderScale}><span>MNIEJ WAŻNE</span><span>PRIORYTET</span></div></div>
          })}</div>
        </section>
        <section className={styles.section} id="optimization-games">
          <SectionHeading number="03" eyebrow="TWOJE GRY" title="W co najczęściej grasz?" description="Wybór jest opcjonalny. Pomoże nam dopasować ustawienia do Twoich zastosowań."/>
          <div className={styles.gameGrid}>{optimizationGames.map((game, index) => {
            const selected = games.includes(game.key)
            return <button className={`${styles.gameCard} ${selected ? styles.selected : ''}`} type="button" aria-pressed={selected} key={game.key} onClick={() => toggleGame(game.key)} style={{ '--game-hue': `${210 + index * 13}deg` } as CSSProperties}><span className={styles.gameArt}><span>{game.short}</span><i/><Gamepad2 size={20}/></span><span className={styles.gameLabel}>{game.label}{selected && <Check size={14}/>}</span></button>
          })}</div>
          {games.includes('other') && <label className={`${styles.field} ${styles.otherGame}`}>Nazwa innej gry<input value={otherGame} onChange={(event) => setOtherGame(event.target.value)} required minLength={2} maxLength={100} placeholder="Wpisz nazwę gry"/></label>}
        </section>
        <section className={styles.section} id="optimization-computer">
          <SectionHeading number="04" eyebrow="TWÓJ SPRZĘT" title="Poznajmy Twój komputer." description="Podaj znane informacje. Jeśli nie znasz podzespołów, pomożemy Ci je sprawdzić."/>
          <div className={styles.hardwarePanel}><div className={styles.deviceSelect}><span>Rodzaj urządzenia <b>*</b></span><div><label><input type="radio" name="deviceType" required checked={computer.deviceType === 'desktop'} onChange={() => updateComputer('deviceType', 'desktop')}/><Monitor size={18}/> Komputer stacjonarny</label><label><input type="radio" name="deviceType" checked={computer.deviceType === 'laptop'} onChange={() => updateComputer('deviceType', 'laptop')}/><Laptop size={18}/> Laptop</label></div></div>
            <label className={styles.checkLine}><input type="checkbox" checked={computer.unknownHardware} onChange={(event) => updateComputer('unknownHardware', event.target.checked)}/><span>Nie znam swoich podzespołów</span></label>
            <div className={styles.formGrid}>
              <label className={styles.field}>Procesor<input value={computer.cpu} disabled={computer.unknownHardware} maxLength={120} onChange={(event) => updateComputer('cpu', event.target.value)} placeholder="np. AMD Ryzen 5"/></label>
              <label className={styles.field}>Karta graficzna<input value={computer.gpu} disabled={computer.unknownHardware} maxLength={120} onChange={(event) => updateComputer('gpu', event.target.value)} placeholder="np. GeForce RTX"/></label>
              <label className={styles.field}>Pamięć RAM<input value={computer.ram} disabled={computer.unknownHardware} maxLength={60} onChange={(event) => updateComputer('ram', event.target.value)} placeholder="np. 16 GB"/></label>
              <label className={styles.field}>System operacyjny<select value={computer.os} onChange={(event) => updateComputer('os', event.target.value)}><option value="">Wybierz, jeśli wiesz</option><option>Windows 10</option><option>Windows 11</option><option>Inny</option><option>Nie wiem</option></select></label>
              <label className={styles.field}>Rozdzielczość monitora<input value={computer.resolution} maxLength={60} onChange={(event) => updateComputer('resolution', event.target.value)} placeholder="np. 1920 × 1080"/></label>
              <label className={styles.field}>Odświeżanie monitora (Hz)<input type="number" min="1" max="1000" step="1" value={computer.refreshRate} onChange={(event) => updateComputer('refreshRate', event.target.value)} placeholder="np. 144"/></label>
              <label className={styles.field}>Aktualna liczba FPS<input type="number" min="1" max="10000" step="1" value={computer.fps} onChange={(event) => updateComputer('fps', event.target.value)} placeholder="np. 120"/></label>
              <label className={`${styles.field} ${styles.fieldWide}`}>Problemy z komputerem<textarea value={computer.problems} maxLength={3000} rows={3} onChange={(event) => updateComputer('problems', event.target.value)} placeholder="Opisz np. spadki FPS, temperatury lub błędy."/></label>
              <label className={`${styles.field} ${styles.fieldWide}`}>Dodatkowe informacje o sprzęcie<textarea value={computer.details} maxLength={2000} rows={3} onChange={(event) => updateComputer('details', event.target.value)} placeholder="Co jeszcze powinniśmy wiedzieć?"/></label>
            </div>
          </div>
        </section>
        <section className={styles.section} id="optimization-packages">
          <SectionHeading number="05" eyebrow="WYBIERZ PAKIET" title="Pakiet dopasowany do Ciebie." description="Zakres i ostateczną cenę potwierdzimy podczas rozmowy. Na tym etapie nic nie płacisz."/>
          <div className={styles.packageGrid}>{packages.map((item) => <label className={`${styles.packageCard} ${packageCode === item.code ? styles.selected : ''}`} key={item.code}><input type="radio" name="package" required checked={packageCode === item.code} onChange={() => setPackageCode(item.code)}/><div className={styles.packageTop}><span>{item.code.toUpperCase()}</span><span className={styles.radioDot}/></div><h3>{item.name}</h3><div className={styles.packagePrice}>{displayPrice(item.price_cents)}</div><p>Zakres pakietu</p><ul>{item.features.map((feature) => <li key={feature}><Check size={14}/>{feature}</li>)}</ul><span className={styles.packageAction}>{packageCode === item.code ? 'Wybrano' : 'Wybierz pakiet'} <ArrowRight size={14}/></span></label>)}</div>
          <label className={`${styles.adviceCard} ${packageCode === 'advice' ? styles.selected : ''}`}><input type="radio" name="package" required checked={packageCode === 'advice'} onChange={() => setPackageCode('advice')}/><CircleHelp size={19}/><span><b>Nie wiem, który pakiet wybrać</b><small>Proszę o kontakt i pomoc w doborze.</small></span><span className={styles.radioDot}/></label>
        </section>
        <section className={styles.section} id="optimization-contact">
          <SectionHeading number="06" eyebrow="KONTAKT I PODSUMOWANIE" title="Porozmawiajmy o Twoim PC." description="Zostaw numer telefonu. Skontaktujemy się, aby ustalić szczegóły i ewentualną cenę."/>
          <div className={styles.finishLayout}><div className={styles.contactPanel}>
            <div className={styles.panelTitle}><span><PhoneCall size={16}/> DANE KONTAKTOWE</span><small>* Pole wymagane</small></div>
            <div className={styles.formGrid}>
              <label className={styles.field}>Imię <b>*</b><input required minLength={2} maxLength={120} autoComplete="given-name" value={contact.name} onChange={(event) => updateContact('name', event.target.value)} placeholder="Twoje imię"/></label>
              <label className={styles.field}>Numer telefonu <b>*</b><input type="tel" required minLength={9} maxLength={32} autoComplete="tel" value={contact.phone} onChange={(event) => updateContact('phone', event.target.value)} placeholder="+48 123 456 789"/><small>Numer powinien zawierać 9–15 cyfr.</small></label>
              <label className={styles.field}>Adres e-mail <small>opcjonalnie</small><input type="email" maxLength={254} autoComplete="email" value={contact.email} onChange={(event) => updateContact('email', event.target.value)} placeholder="twoj@email.pl"/></label>
              <label className={styles.field}>Preferowana godzina kontaktu <small>opcjonalnie</small><input type="time" value={contact.preferredTime} onChange={(event) => updateContact('preferredTime', event.target.value)}/></label>
              <label className={`${styles.field} ${styles.fieldWide}`}>Dodatkowa wiadomość<textarea value={contact.message} maxLength={2000} rows={4} onChange={(event) => updateContact('message', event.target.value)} placeholder="Napisz, jeśli chcesz nam coś przekazać."/></label>
            </div>
            <div className={styles.privacy}><ShieldCheck size={18}/><p>Twoje dane wykorzystamy do kontaktu i obsługi zgłoszenia. Podanie danych jest dobrowolne, ale numer telefonu jest potrzebny do kontaktu. Zgłoszenie jest bezpłatne; zakres i ewentualną cenę ustalimy z Tobą. <Link href="/polityka-prywatnosci" target="_blank" rel="noreferrer">Polityka prywatności</Link></p></div>
            <label className={styles.consent}><input type="checkbox" checked={consent} required onChange={(event) => setConsent(event.target.checked)}/><span>{optimizationConsent} <b>*</b></span></label>
            <label className={styles.honeypot} aria-hidden="true">Nie wypełniaj<input value={website} onChange={(event) => setWebsite(event.target.value)} tabIndex={-1} autoComplete="off"/></label>
            {tokenState === 'error' && <p className={styles.error} role="alert">{tokenError} <button type="button" onClick={() => void prepareToken()}>Spróbuj ponownie</button></p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button type="submit" className={styles.submitButton} disabled={busy || !accepting || tokenState === 'loading'}>{busy ? 'WYSYŁANIE ZGŁOSZENIA…' : 'ZAMÓW OPTYMALIZACJĘ'} <ArrowRight size={17}/></button>
            <p className={styles.submitNote}>Bez płatności online. Zadzwonimy, aby ustalić szczegóły.</p>
          </div>
          <aside className={styles.summary}><div className={styles.summaryHead}><span>PODSUMOWANIE / TWÓJ PROFIL</span><Cpu size={18}/></div>
            <div className={styles.summaryBlock}><span>PAKIET</span><b>{packageCode === 'advice' ? 'Pomoc w wyborze pakietu' : selectedPackage?.name ?? 'Nie wybrano'}</b><small>{selectedPackage ? displayPrice(selectedPackage.price_cents) : 'Cena do ustalenia'}</small>{selectedPackage && <ul>{selectedPackage.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>}</div>
            <div className={styles.summaryBlock}><span>OBSZARY OPTYMALIZACJI</span><p>{categories.length ? optimizationCategories.filter((item) => categories.includes(item.key)).map((item) => item.label).join(' · ') : 'Nie wybrano'}</p></div>
            <div className={styles.summaryBlock}><span>PRIORYTETY</span><div className={styles.summaryPriorities}>{optimizationPriorities.map((item) => <div key={item.key}><span>{item.label}</span><b>{priorities[item.key]}%</b></div>)}</div></div>
            <div className={styles.summaryBlock}><span>GRY</span><p>{games.length ? optimizationGames.filter((item) => games.includes(item.key)).map((item) => item.key === 'other' ? otherGame || 'Inna gra' : item.label).join(' · ') : 'Nie wybrano'}</p></div>
            <div className={styles.summaryBlock}><span>KOMPUTER</span><p>{computer.deviceType === 'desktop' ? 'Komputer stacjonarny' : computer.deviceType === 'laptop' ? 'Laptop' : 'Nie wybrano'}{computer.unknownHardware ? ' · Podzespoły nieznane' : [computer.cpu, computer.gpu, computer.ram].filter(Boolean).map((value) => ` · ${value}`).join('')}{[computer.os, computer.resolution, computer.refreshRate ? `${computer.refreshRate} Hz` : '', computer.fps ? `${computer.fps} FPS` : ''].filter(Boolean).map((value) => ` · ${value}`).join('')}</p>{computer.problems && <p>Problemy: {computer.problems}</p>}{computer.details && <p>Informacje o sprzęcie: {computer.details}</p>}</div>
            <div className={styles.summaryBlock}><span>KONTAKT</span><p>{[contact.name, contact.phone, contact.email, contact.preferredTime ? `godz. ${contact.preferredTime}` : ''].filter(Boolean).join(' · ') || 'Uzupełnij dane'}</p>{contact.message && <p>Wiadomość: {contact.message}</p>}</div>
            <div className={styles.summaryBlock}><span>WARUNKI KONTAKTU</span><p>{consent ? 'Potwierdzone' : 'Nie potwierdzono'}</p></div>
            <div className={styles.summaryBottom}><ShieldCheck size={16}/><span>Bezpieczeństwo systemu pozostaje włączone.</span></div>
          </aside></div>
        </section>
      </form>
    </div>
  </div>
}
