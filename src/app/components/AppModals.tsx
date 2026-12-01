import React, { useEffect } from 'react';
import SearchScreen from './SearchScreen';
import SideMenu from './SideMenu';
import { goToSignIn } from './signInPath';
import AudioPlayer from './AudioPlayer';
import { CartModal } from './CartModal';
import { useModals } from '../contexts/ModalContext';
import { useAuth } from '../hooks/useAuth';
import { useEpisodePlayer } from '../hooks/useEpisodePlayer';

interface AppModalsProps {
  onLogout: () => Promise<void>;
}

export const AppModals: React.FC<AppModalsProps> = ({ 
  onLogout 
}) => {
  const { 
    showSearch, 
    setShowSearch,
    showSideMenu, 
    setShowSideMenu,
    showLogin, 
    setShowLogin,
    showAudioPlayer, 
    setShowAudioPlayer 
  } = useModals();
  
  const { isLoggedIn } = useAuth();
  const { currentEpisode, miniPlayerControls } = useEpisodePlayer();

  // There is no password sign-in: asked to sign in, send them to the email-link page that fits.
  useEffect(() => {
    if (!showLogin) return;
    setShowLogin(false);
    goToSignIn();
  }, [showLogin, setShowLogin]);

  const handleExpandAudioPlayer = () => {
    setShowAudioPlayer(true);
  };

  return (
    <>
      {/* Search Screen */}
      {showSearch && (
        <SearchScreen
          isOpen={showSearch}
          onClose={() => setShowSearch(false)}
        />
      )}

      {/* Side Menu */}
      {showSideMenu && (
        <SideMenu
          isOpen={showSideMenu}
          onClose={() => setShowSideMenu(false)}
          isLoggedIn={isLoggedIn}
          onLogout={onLogout}
          onLoginClick={() => setShowLogin(true)}
        />
      )}


      {/* Cart Modal */}
      <CartModal />

      {/* Full Audio Player */}
      {currentEpisode && (
        <AudioPlayer
          episode={currentEpisode}
          isOpen={showAudioPlayer}
          onClose={() => setShowAudioPlayer(false)}
          onNext={miniPlayerControls.onNext}
          onPrevious={miniPlayerControls.onPrevious}
        />
      )}
    </>
  );
};