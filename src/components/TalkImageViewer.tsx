import AnalysisDialog from './AnalysisDialog'

export default function TalkImageViewer({ title, src, onClose }: { title: string; src: string; onClose: () => void }) {
  return <AnalysisDialog title={title} className="talk-photo-viewer" closeText="×" onClose={onClose}>
    <img src={src} alt={title} />
  </AnalysisDialog>
}
