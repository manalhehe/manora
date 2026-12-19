import heroWellness from '../assets/hero-wellness.jpg'
import organicSculpture from '../assets/organic-sculpture.jpg'

function HeroVisual() {
  return (
    <div
      className="hero-media-composition"
      aria-label="Editorial wellness portrait bathed in morning light alongside a 3D organic lavender and dusty pink glass sculpture"
    >
      <div className="hero-photo-frame">
        <img
          src={heroWellness}
          alt="Serene woman in cream silk resting in warm morning sunlight beside dusty pink and icy blue linen curtains"
        />
        <div className="hero-photo-vignette" aria-hidden="true" />
        <div className="hero-photo-tag">
          <span aria-hidden="true">✳</span>
          <span>THE ART OF DAILY RITUAL</span>
        </div>
      </div>

      <figure className="hero-sculpture-inset">
        <img
          src={organicSculpture}
          alt="3D organic sculpture of frosted lavender petals, dusty pink pearl sphere, and icy blue glass ribbon"
        />
      </figure>

      <div className="hero-floating-card">
        <div className="note-check" aria-hidden="true">✓</div>
        <div>
          <strong>One quiet promise a day</strong>
          <span>Calm consistency beats perfection.</span>
        </div>
      </div>
    </div>
  )
}

export default HeroVisual
