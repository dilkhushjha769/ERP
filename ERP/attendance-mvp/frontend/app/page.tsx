import Link from 'next/link'
import './hero.css'

export default function Home() {
  return (
    <div className="maple-landing">
      <header className="maple-landing__header">
        <div className="maple-landing__brand">
          <span className="maple-landing__mark" aria-hidden="true">M</span>
          <span>Maple Grove School</span>
        </div>
        <Link className="maple-landing__nav" href="/attendance">Attendance</Link>
      </header>
      <main className="maple-landing__main">
        <div className="maple-landing__intro">
          <p className="maple-landing__label">Teacher workspace</p>
          <h1>Take class attendance.</h1>
          <p className="maple-landing__intro-text">
            Mark each learner present, absent, or late, then save the daily register.
          </p>
          <Link className="maple-landing__primary" href="/attendance">
            Open attendance <span aria-hidden="true">→</span>
          </Link>
        </div>
        <section className="maple-landing__preview" aria-labelledby="sample-heading">
          <div className="maple-landing__preview-header">
            <div>
              <p className="maple-landing__label">Example register</p>
              <h2 id="sample-heading">Class 7A</h2>
            </div>
            <span className="maple-landing__preview-tag">Sample data</span>
          </div>
          <ul className="maple-landing__register">
            <li><span>Aarav Mehta</span><span data-status="present">Present</span></li>
            <li><span>Mira Shah</span><span data-status="late">Late</span></li>
            <li><span>Leena Rao</span><span data-status="absent">Absent</span></li>
          </ul>
        </section>
      </main>
    </div>
  )
}
