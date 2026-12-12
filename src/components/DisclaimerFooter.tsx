interface DisclaimerFooterProps {
  className: string;
}

export function DisclaimerFooter({ className }: DisclaimerFooterProps) {
  return (
    <footer className={className}>
      <p className="footer-lead">非官方非營利歌迷應援練習工具</p>
      <p className="footer-legal">
        音樂、歌詞與封面等版權皆屬 <span className="footer-nowrap">Official髭男dism</span> 及原權利人所有，
        <br className="footer-br" />
        僅供練習交流使用，如有版權疑慮請聯繫移除。
      </p>
      <p className="footer-contact">
        資料勘誤與聯繫 IG：
        <a
          href="https://www.instagram.com/higedan_live/"
          target="_blank"
          rel="noopener noreferrer"
        >
          @higedan_live
        </a>
      </p>
    </footer>
  );
}
