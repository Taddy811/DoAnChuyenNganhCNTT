import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./home.module.css";

export const metadata: Metadata = {
  description: "Cổng học tập và điểm danh dành cho sinh viên, giảng viên và quản trị viên.",
  other: { "page-type": "software", "site-kind": "software" },
};

const icons = {
  book: "M12 6.5C9 4.5 5.5 4.5 3 5.5v13c2.5-1 6-1 9 1 3-2 6.5-2 9-1v-13c-2.5-1-6-1-9 1Zm0 0v13",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  down: "M12 4v15m-6-6 6 6 6-6",
  calendar: "M8 3v4m8-4v4M3 10h18M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Zm2 10h2m4 0h2",
  qr: "M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm12 0h3v3h3m-6 3h6m-9-9h1",
  file: "M6 3h8l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v5h5m-10 5h6m-6 4h6",
  users: "M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m17 0v-2a4 4 0 0 0-3-4m-3-11a4 4 0 0 1 0 8M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  history: "M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7m2-5v5l3 2",
  chat: "M20 11a7 7 0 0 1-7 7H8l-4 3v-5a7 7 0 0 1-1-4v-1a7 7 0 0 1 7-7h3a7 7 0 0 1 7 7Zm-12 0h7",
  check: "m5 12 4 4L19 6",
  login: "M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M3 12h12m-5-5 5 5-5 5",
} as const;

type IconName = keyof typeof icons;

function Icon({ name }: { name: IconName }) {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}

const features = [
  { icon: "calendar", title: "Lịch học", description: "Xem các buổi học sắp tới theo môn, kiểm tra giờ và phòng học trước khi đến lớp." },
  { icon: "qr", title: "Điểm danh QR", description: "Giảng viên mở phiên điểm danh. Sinh viên quét mã QR của buổi học ngay trên tài khoản của mình." },
  { icon: "file", title: "Bài tập trực tuyến", description: "Theo dõi thời hạn, nộp tệp bài làm và kiểm tra trạng thái nộp của từng bài." },
  { icon: "users", title: "Quản lý lớp học", description: "Giảng viên xem thông tin lớp phụ trách, danh sách sinh viên và lịch của từng lớp." },
  { icon: "history", title: "Lịch sử điểm danh", description: "Tra cứu kết quả theo từng buổi và mở chi tiết để xem thời gian, vị trí đã được ghi nhận." },
  { icon: "chat", title: "Điểm và phản hồi", description: "Xem điểm và nhận xét của giảng viên ngay trên bài nộp để biết phần nào cần cải thiện." },
] satisfies { icon: IconName; title: string; description: string }[];

const steps = [
  { icon: "login", title: "Đăng nhập", description: "Mở không gian học tập bằng tài khoản sinh viên của bạn." },
  { icon: "calendar", title: "Xem lịch học", description: "Kiểm tra môn học, thời gian và phòng của buổi học sắp tới." },
  { icon: "qr", title: "Điểm danh tại lớp", description: "Quét mã QR khi giảng viên mở phiên và xem lại kết quả trong lịch sử." },
] satisfies { icon: IconName; title: string; description: string }[];

function Brand() {
  return (
    <Link href="/" className={styles.brand}>
      <span className={styles.brandMark}><Icon name="book" /></span>
      <span>E-LEARNING <span className={styles.brandSuffix}>LMS</span></span>
    </Link>
  );
}

function LoginLink() {
  return (
    <Link href="/login" className={styles.primary}>
      Đăng nhập <Icon name="arrow" />
    </Link>
  );
}

function DashboardPreview() {
  return (
    <figure className={styles.preview} data-enter-media>
      <div className={styles.previewGlow} aria-hidden="true" />
      <div className={styles.window}>
        <div className={styles.windowBar} aria-hidden="true">
          <span className={styles.windowDots}><i /><i /><i /></span>
          <span>Không gian sinh viên</span>
        </div>
        <Image
          src="/lms-student-preview.png"
          width={1440}
          height={850}
          unoptimized
          fetchPriority="high"
          loading="eager"
          alt="Bảng tổng quan sinh viên với lịch học sắp tới và nút Điểm danh"
        />
      </div>
      <div className={styles.previewTag} aria-hidden="true">
        <span className={styles.previewIcon}><Icon name="qr" /></span>
        <span><strong>Điểm danh QR</strong><small>Tra cứu theo từng buổi học</small></span>
      </div>
    </figure>
  );
}

const workflowTitle = "Quy trình điểm danh";

export default function LandingPage() {
  return (
    <div className={styles.home}>
      <a href="#home-content" className={styles.skipLink}>Đến nội dung chính</a>
      <div className={styles.masthead} id="dashboard">
        <header className={styles.header}>
          <nav className={`${styles.wrap} ${styles.nav}`} aria-label="Điều hướng chính">
            <Brand />
            <div className={styles.navLinks}>
              <Link href="/" aria-current="page">Trang chủ</Link>
              <a href="#modules">Tính năng</a>
              <a href="#workflow">Quy trình</a>
              <Link href="/register">Đăng ký quản trị</Link>
            </div>
            <LoginLink />
          </nav>
        </header>

        <main id="home-content" tabIndex={-1}>
          <section className={`${styles.wrap} ${styles.hero}`} aria-labelledby="home-title" data-enter>
            <div className={styles.heroCopy}>
              <p className={styles.badge}>Hệ thống quản lý học tập</p>
              <h1 id="home-title">Cổng học tập<br />và <em>điểm danh</em></h1>
              <p className={styles.heroIntro}>
                Xem lịch học, quét mã QR tại lớp và nộp bài trong cùng một hệ thống. Giảng viên có thể quản lý lớp và gửi phản hồi ngay trên bài nộp.
              </p>
              <div className={styles.heroActions}>
                <LoginLink />
                <a href="#modules" className={styles.secondary}>Xem tính năng <Icon name="down" /></a>
              </div>
              <div className={styles.roles}>
                <span className={styles.roleIcon}><Icon name="users" /></span>
                <div><strong>3 vai trò trong hệ thống</strong><p>Sinh viên · Giảng viên · Quản trị viên</p></div>
              </div>
            </div>
            <DashboardPreview />
          </section>

          <section id="desktop-features" className={styles.features} aria-labelledby="features-title">
            <div className={styles.wrap} id="modules">
              <div className={styles.sectionHeading}>
                <h2 id="features-title">Tính năng học tập</h2>
                <p>Từ lịch học trên lớp đến bài nộp và kết quả điểm danh, mỗi việc đều có mục riêng để bạn tìm lại khi cần.</p>
              </div>
              <div className={styles.featureGrid}>
                {features.map(({ icon, title, description }) => (
                  <article key={title} className={styles.feature}>
                    <span className={styles.featureIcon}><Icon name={icon} /></span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section id="workflow" className={styles.workflow} aria-labelledby="workflow-title" data-moment="letters-assemble">
            <div className={`${styles.wrap} ${styles.workflowGrid}`}>
              <div className={styles.workflowIntro}>
                <h2 id="workflow-title" aria-label={workflowTitle}>
                  {workflowTitle.split(" ").map((word, wordIndex, words) => (
                    <span className={styles.word} key={word} aria-hidden="true">
                      {Array.from(word, (letter, index) => (
                        <span className={styles.letter} key={index} style={{ "--letter-index": wordIndex * 5 + index } as CSSProperties}>{letter}</span>
                      ))}
                      {wordIndex < words.length - 1 ? " " : null}
                    </span>
                  ))}
                </h2>
                <p>Ba bước từ lúc mở cổng sinh viên đến khi ghi nhận có mặt tại lớp.</p>
              </div>
              <ol className={styles.steps}>
                {steps.map(({ icon, title, description }, index) => (
                  <li key={title}>
                    <span className={styles.stepIcon}><Icon name={icon} /></span>
                    <div><h3>{title}</h3><p>{description}</p></div>
                    <span className={styles.stepNumber} aria-hidden="true">0{index + 1}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </main>
      </div>

      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <div className={styles.footerGrid}>
            <div className={styles.footerAbout}>
              <Brand />
              <p>Cổng quản lý lớp học, bài tập và điểm danh dành cho sinh viên, giảng viên và quản trị viên.</p>
            </div>
            <nav aria-label="Liên kết nhanh">
              <h2>Liên kết nhanh</h2>
              <a href="#modules">Tính năng</a>
              <a href="#workflow">Quy trình</a>
            </nav>
            <nav aria-label="Tài khoản">
              <h2>Tài khoản</h2>
              <Link href="/login">Đăng nhập</Link>
              <Link href="/register">Đăng ký quản trị</Link>
            </nav>
          </div>
          <div className={styles.footerBottom}>
            <p>© {new Date().getFullYear()} E-LEARNING LMS</p>
            <a href="#dashboard">Về đầu trang ↑</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
