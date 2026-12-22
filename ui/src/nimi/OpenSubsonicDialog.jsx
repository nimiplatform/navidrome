import React, { useCallback, useEffect, useState } from 'react'
import { useNotify } from 'react-admin'
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  TextField,
  Typography,
  makeStyles,
} from '@material-ui/core'
import {
  MdClose,
  MdContentCopy,
  MdFolderOpen,
  MdLibraryMusic,
  MdRefresh,
} from 'react-icons/md'
import subsonic from '../subsonic'
import { getNavidromeHostBridge } from './library-provider'

const useStyles = makeStyles((theme) => ({
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: theme.spacing(1.5),
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    marginTop: theme.spacing(1),
  },
  section: {
    marginBottom: theme.spacing(2.5),
  },
  hint: {
    color: theme.palette.text.secondary,
    marginTop: theme.spacing(0.75),
    fontSize: '0.8125rem',
  },
  actionsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
    marginTop: theme.spacing(1.25),
  },
}))

export const OpenSubsonicDialog = ({ open, onClose }) => {
  const classes = useStyles()
  const notify = useNotify()
  const [serverInfo, setServerInfo] = useState(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)

  const username =
    (typeof localStorage !== 'undefined' && localStorage.getItem('username')) ||
    ''

  const loadInfo = useCallback(async () => {
    const host = getNavidromeHostBridge()
    if (!host) {
      setServerInfo({
        openSubsonicUrl: window.location.origin,
        port: Number(window.location.port) || 4533,
        musicFolder: '(Managed by Navidrome server)',
        status: 'ready',
      })
      return
    }
    setLoading(true)
    try {
      const info = await host.getServerInfo()
      setServerInfo(info)
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to read Navidrome server info.',
        { type: 'warning' },
      )
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    if (open) {
      void loadInfo()
    }
  }, [open, loadInfo])

  const handleCopyUrl = async () => {
    if (!serverInfo?.openSubsonicUrl) return
    try {
      await navigator.clipboard.writeText(serverInfo.openSubsonicUrl)
      notify('Copied OpenSubsonic URL to clipboard', { type: 'info' })
    } catch {
      notify(serverInfo.openSubsonicUrl, { type: 'info' })
    }
  }

  const handleOpenMusicFolder = async () => {
    const host = getNavidromeHostBridge()
    if (!host) return
    await host.openMusicFolder()
  }

  const handleChooseMusicFolder = async () => {
    const host = getNavidromeHostBridge()
    if (!host || busy) return
    setBusy(true)
    try {
      const updated = await host.chooseMusicFolder()
      if (updated) {
        setServerInfo(updated)
        notify('Updated Music Folder and restarted Navidrome server. Triggering scan...', {
          type: 'info',
        })
        await subsonic.startScan({ fullScan: 'true' }).catch(() => undefined)
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to switch Music Folder.',
        { type: 'warning' },
      )
    } finally {
      setBusy(false)
    }
  }

  const handleTriggerScan = async () => {
    if (busy) return
    setBusy(true)
    try {
      await subsonic.startScan({ fullScan: 'false' })
      notify('Navidrome library scan started', { type: 'info' })
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to trigger library scan.',
        { type: 'warning' },
      )
    } finally {
      setBusy(false)
    }
  }

  const hostAvailable = Boolean(getNavidromeHostBridge())

  return (
    <Dialog
      open={Boolean(open)}
      onClose={() => !busy && onClose && onClose()}
      maxWidth="sm"
      fullWidth
      aria-labelledby="opensubsonic-info-title"
    >
      <DialogTitle id="opensubsonic-info-title" disableTypography className={classes.header}>
        <div className={classes.headerLeft}>
          <MdLibraryMusic size={22} />
          <Typography variant="h6">OpenSubsonic &amp; Music Folder</Typography>
        </div>
        <IconButton size="small" aria-label="Close" onClick={onClose} disabled={busy}>
          <MdClose size={20} />
        </IconButton>
      </DialogTitle>
      <Divider />
      <DialogContent>
        {loading && !serverInfo ? (
          <Box display="flex" justifyContent="center" py={3}>
            <CircularProgress size={28} />
          </Box>
        ) : (
          <>
            <div className={classes.section}>
              <Typography variant="subtitle2">Local OpenSubsonic Endpoint</Typography>
              <div className={classes.row}>
                <TextField
                  fullWidth
                  size="small"
                  variant="outlined"
                  value={serverInfo?.openSubsonicUrl || 'http://127.0.0.1:4533'}
                  InputProps={{ readOnly: true }}
                  inputProps={{ 'data-testid': 'opensubsonic-url-input' }}
                />
                <Button
                  variant="outlined"
                  startIcon={<MdContentCopy />}
                  onClick={handleCopyUrl}
                >
                  Copy
                </Button>
              </div>
              <Typography className={classes.hint}>
                Connect Feishin or any OpenSubsonic / Subsonic client to this loopback URL using
                your Navidrome username{username ? ` (${username})` : ''} and password.
              </Typography>
            </div>

            <div className={classes.section}>
              <Typography variant="subtitle2">Local Music Folder</Typography>
              <div className={classes.row}>
                <TextField
                  fullWidth
                  size="small"
                  variant="outlined"
                  value={serverInfo?.musicFolder || ''}
                  InputProps={{ readOnly: true }}
                  inputProps={{ 'data-testid': 'music-folder-input' }}
                />
              </div>
              <Typography className={classes.hint}>
                Drop .mp3, .flac, .ogg, .m4a, .opus, or .wav files into this folder, then run a scan.
              </Typography>
              <div className={classes.actionsRow}>
                {hostAvailable && (
                  <>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<MdFolderOpen />}
                      onClick={handleOpenMusicFolder}
                      disabled={busy}
                    >
                      Open Folder
                    </Button>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={handleChooseMusicFolder}
                      disabled={busy}
                    >
                      Change Folder...
                    </Button>
                  </>
                )}
                <Button
                  variant="contained"
                  color="primary"
                  size="small"
                  startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <MdRefresh />}
                  onClick={handleTriggerScan}
                  disabled={busy}
                >
                  Scan Library Now
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
      <Divider />
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default OpenSubsonicDialog
