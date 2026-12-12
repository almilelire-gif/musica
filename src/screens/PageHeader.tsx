import { useNavigate } from 'react-router-dom';
import { IconBack } from '../components/Icons';

export function BackButton() {
  const navigate = useNavigate();
  return (
    <button
      className="icon-btn back-btn"
      onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
      aria-label="Volver"
    >
      <IconBack size={26} />
    </button>
  );
}
