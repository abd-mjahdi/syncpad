import { Link } from "react-router-dom";
import Brand from "../components/Brand";
import "../home.css";

function Home() {
  return (
    <div className="home">
      <div className="hero-card">
        <nav className="navbar">
          <Brand to="/" size="lg" />

          <div className="nav-links">
            <Link to="/login" className="nav-link">Sign in</Link>
            <Link to="/register" className="nav-pill">Sign up</Link>
          </div>
        </nav>

        <main className="hero-body">
          <div className="hero-content">
            <h1 className="enter" style={{ "--delay": "100ms" }}>
              Write together.
              <br />
              Stay in sync.
            </h1>

            <p className="enter" style={{ "--delay": "200ms" }}>
              A simple collaborative text editor. Create a pad, share the
              link, and write together while everyone sees changes live.
            </p>

            <Link
              to="/register"
              className="primary-button enter"
              style={{ "--delay": "300ms" }}
            >
              Get started
            </Link>
          </div>
        </main>

        <div className="hero-image">
          <picture>
            <source
              media="(max-width: 700px)"
              srcSet="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
            />
            <img
  src="/images/hero_1600.webp"
  srcSet="/images/hero_800.webp 800w, /images/hero_1200.webp 1200w, /images/hero_1600.webp 1600w, /images/hero_2400.webp 2400w"
  sizes="62vw"
  width="1600"
  height="1280"
  alt=""
  loading="eager"
  decoding="async"
/>
          </picture>
        </div>
      </div>
    </div>
  );
}

export default Home;