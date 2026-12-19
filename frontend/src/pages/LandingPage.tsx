import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import HeroVisual from '../components/HeroVisual'
import organicSculpture from '../assets/organic-sculpture.jpg'
import ritualStillLife from '../assets/ritual-still-life.jpg'
import './LandingPage.css'

const features = [
  {
    number: '01',
    title: 'Nutrition',
    description: 'Search global foods, log homemade recipes, and nourish yourself without obsession or guesswork.',
    tone: 'plum',
    icon: (
      <>
        <path d="M12 21c-4.1-2.6-6.3-5.8-6.3-9.2A6.3 6.3 0 0 1 12 5.5a6.3 6.3 0 0 1 6.3 6.3c0 3.4-2.2 6.6-6.3 9.2Z" />
        <path d="M12 5.5c0-1.6.9-3 2.5-4M12 19v-8" />
      </>
    ),
  },
  {
    number: '02',
    title: 'Movement',
    description: 'Track strength, walks, mobility, and gentle sessions built around energy—not guilt.',
    tone: 'blue',
    icon: (
      <>
        <path d="M6.5 9v6M3.5 10.5v3M17.5 9v6M20.5 10.5v3M6.5 12h11" />
      </>
    ),
  },
  {
    number: '03',
    title: 'Daily Rituals',
    description: 'Turn small promises into effortless morning and evening anchors that genuinely stick.',
    tone: 'pink',
    icon: (
      <>
        <path d="M12 20.2S4 15.7 4 9.8a4.2 4.2 0 0 1 8-1.8 4.2 4.2 0 0 1 8 1.8c0 5.9-8 10.4-8 10.4Z" />
      </>
    ),
  },
  {
    number: '04',
    title: 'Discipline',
    description: 'See your 30-day rhythm unfold clearly and celebrate showing up even on quiet days.',
    tone: 'lavender',
    icon: (
      <>
        <path d="M12 3.5 19 6v5.2c0 4.5-2.9 7.7-7 9.3-4.1-1.6-7-4.8-7-9.3V6l7-2.5Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  },
  {
    number: '05',
    title: 'Mindset',
    description: 'Clarify the intentions that matter right now and let every habit serve who you are becoming.',
    tone: 'cream',
    icon: (
      <>
        <path d="M9.5 18h5M10 21h4M8.2 14.5a6 6 0 1 1 7.6 0c-.8.6-1.3 1.5-1.3 2.5h-5c0-1-.5-1.9-1.3-2.5Z" />
        <path d="M12 2v1.5M4.9 4.9 6 6M2 12h1.5M22 12h-1.5M19.1 4.9 18 6" />
      </>
    ),
  },
  {
    number: '06',
    title: 'AI Companion',
    description: 'Thoughtful, personalized wellness guidance and effortless food insight—coming soon.',
    tone: 'glass',
    badge: 'Coming soon',
    icon: (
      <>
        <path d="M12 3 13.8 8.2 19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
        <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
      </>
    ),
  },
]

const steps = [
  {
    number: '01',
    title: 'Define your sanctuary',
    description: 'Begin with a calm, visual onboarding shaped around your timezone, intentions, and real-life schedule.',
  },
  {
    number: '02',
    title: 'Anchor your daily rhythm',
    description: 'Log meals from global food databases, record movement, and check off rituals that feel restorative.',
  },
  {
    number: '03',
    title: 'Watch consistency compound',
    description: 'Track meaningful progress over time—without toxic streaks or overwhelming noise.',
  },
]

function LandingPage() {
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content">
        {/* ---------- EDITORIAL LUXURY HERO ---------- */}
        <section className="hero-section" aria-labelledby="hero-title">
          <div className="hero-inner page-width">
            <div className="hero-copy">
              <span className="eyebrow">
                <span className="eyebrow-dot" />
                Modern Luxury Wellness
              </span>
              <h1 id="hero-title">
                Elevate the way you <em>live, move &amp; nourish.</em>
              </h1>
              <p className="hero-description">
                MANORA brings your nutrition, daily rituals, movement, and mindset into one serene, art-directed sanctuary—designed for real consistency, not fleeting perfection.
              </p>
              <div className="hero-actions">
                <a className="button button-primary" href="/register">
                  Begin your journey <span aria-hidden="true">↗</span>
                </a>
                <a className="button button-text" href="#about">
                  Explore the philosophy
                </a>
              </div>
              <dl className="hero-metrics" aria-label="Platform highlights">
                <div>
                  <dt>Global</dt>
                  <dd>Food search &amp; recipes</dd>
                </div>
                <div>
                  <dt>Calm</dt>
                  <dd>Daily habit tracking</dd>
                </div>
                <div>
                  <dt>Honest</dt>
                  <dd>Real stored metrics</dd>
                </div>
              </dl>
            </div>
            <HeroVisual />
          </div>

          <div className="brand-ticker" aria-label="Our pillars">
            <div className="brand-ticker-inner page-width">
              <span>NOURISHMENT</span><i>✳</i>
              <span>MOVEMENT</span><i>✳</i>
              <span>RITUALS</span><i>✳</i>
              <span>DISCIPLINE</span><i>✳</i>
              <span>MINDSET</span>
            </div>
          </div>
        </section>

        {/* ---------- ABOUT / EDITORIAL STILL LIFE ---------- */}
        <section className="about-section section-pad" id="about" aria-labelledby="about-title">
          <div className="about-inner page-width">
            <figure className="about-photo">
              <img
                src={ritualStillLife}
                alt="Warm cream travertine flat lay with dusty pink ceramic cup, lavender glass carafe, eucalyptus, and open linen journal"
              />
            </figure>
            <div className="about-content">
              <p className="eyebrow">01 / Our philosophy</p>
              <h2 id="about-title">
                A better you, curated <em>one quiet day at a time.</em>
              </h2>
              <p className="about-lead">
                Wellness shouldn&apos;t feel loud, clinical, or exhausting. MANORA replaces cluttered trackers with an editorial space that honors your energy, your culture, and your pace.
              </p>
              <p className="about-body">
                From logging homemade meals and global ingredients to keeping small daily promises, every detail is designed to feel grounding the moment you open it.
              </p>
              <a className="editorial-link" href="/register">
                Create your personal sanctuary <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </section>

        {/* ---------- ASYMMETRIC PILLAR BENTO ---------- */}
        <section className="features-section section-pad" id="features" aria-labelledby="features-title">
          <div className="page-width">
            <div className="section-heading">
              <div>
                <p className="eyebrow">02 / Everything in harmony</p>
                <h2 id="features-title">
                  Your whole self.<br />
                  <em>One refined space.</em>
                </h2>
              </div>
              <p className="section-intro">
                No all-or-nothing rules. Six thoughtfully connected pillars designed to support how you actually live.
              </p>
            </div>
            <div className="feature-grid">
              {features.map((feature) => (
                <article className={`feature-card tone-${feature.tone}`} key={feature.title}>
                  <div className="feature-card-top">
                    <span className="feature-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        {feature.icon}
                      </svg>
                    </span>
                    <span className="feature-number">{feature.number}</span>
                  </div>
                  <div className="feature-card-copy">
                    <div className="feature-title-line">
                      <h3>{feature.title}</h3>
                      {feature.badge && <span className="feature-badge">{feature.badge}</span>}
                    </div>
                    <p>{feature.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- DEEP PLUM IMMERSIVE JOURNEY ---------- */}
        <section className="journey-section section-pad" id="journey" aria-labelledby="journey-title">
          <div className="journey-inner page-width">
            <div className="journey-copy">
              <p className="eyebrow journey-eyebrow">03 / How it unfolds</p>
              <h2 id="journey-title">
                Small steps.<br />
                <em>Lasting transformation.</em>
              </h2>
              <ol className="journey-steps">
                {steps.map((step) => (
                  <li className="journey-step" key={step.number}>
                    <span className="step-number">{step.number}</span>
                    <div>
                      <h3>{step.title}</h3>
                      <p>{step.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <figure className="journey-art">
              <img
                src={organicSculpture}
                alt="Sculptural 3D frosted lavender glass petals, dusty pink pearl sphere, and icy blue ribbon on deep plum"
              />
            </figure>
          </div>
        </section>

        {/* ---------- FINAL EDITORIAL CTA ---------- */}
        <section className="final-cta-section" id="final-cta" aria-labelledby="cta-title">
          <div className="final-cta page-width">
            <p className="eyebrow">This is your moment</p>
            <h2 id="cta-title">
              Your next chapter begins <em>with one intentional decision.</em>
            </h2>
            <a className="button button-primary" href="/register">
              Start your transformation <span aria-hidden="true">↗</span>
            </a>
            <p className="cta-footnote">Calm by design. Honest by default. Built around you.</p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}

export default LandingPage
