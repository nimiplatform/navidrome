import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useDataProvider, useNotify, useRefresh } from 'react-admin'
import {
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Tab,
  Tabs,
  TextField,
  Typography,
  makeStyles,
} from '@material-ui/core'
import { MdClose, MdPlaylistAdd, MdQueueMusic, MdStop } from 'react-icons/md'
import subsonic from '../subsonic'
import {
  MUSIC_CURATOR_SLOT_ID,
  runMusicCuratorStream,
} from './curator'
import { subscribeNimiAccountSessionCleared } from './runtime-lifecycle'

const useStyles = makeStyles((theme) => ({
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing(1.5),
    paddingRight: theme.spacing(1.5),
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  },
  chipsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
    marginTop: theme.spacing(1.5),
    marginBottom: theme.spacing(2),
  },
  outputBox: {
    marginTop: theme.spacing(2),
    padding: theme.spacing(1.5),
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.default,
    whiteSpace: 'pre-wrap',
    maxHeight: 220,
    overflowY: 'auto',
    fontSize: '0.875rem',
  },
  draftBox: {
    marginTop: theme.spacing(2),
    padding: theme.spacing(1.5),
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
  },
  trackList: {
    maxHeight: 220,
    overflowY: 'auto',
    marginTop: theme.spacing(1),
  },
  errorBanner: {
    marginTop: theme.spacing(1.5),
    padding: theme.spacing(1.25),
    borderRadius: theme.shape.borderRadius,
    backgroundColor: 'rgba(211, 47, 47, 0.12)',
    color: theme.palette.error.main,
    fontSize: '0.875rem',
  },
  infoHint: {
    marginTop: theme.spacing(1),
    color: theme.palette.text.secondary,
    fontSize: '0.8125rem',
  },
}))

const PLAYLIST_PRESETS = [
  'Late night focus & ambient grooves',
  'Upbeat morning energy mix',
  'Deep album cuts & favorites',
]

const LINER_PRESETS = [
  'Summarize my listening taste profile',
  'Write musicologist liner notes for my top albums',
]

async function fetchRealLibrarySnapshot(dataProvider) {
  const [songsRes, albumsRes] = await Promise.all([
    dataProvider.getList('song', {
      pagination: { page: 1, perPage: 150 },
      sort: { field: 'playCount', order: 'DESC' },
      filter: {},
    }),
    dataProvider.getList('album', {
      pagination: { page: 1, perPage: 40 },
      sort: { field: 'recently_added', order: 'DESC' },
      filter: {},
    }),
  ])

  const rawSongs = Array.isArray(songsRes.data) ? songsRes.data : []
  const rawAlbums = Array.isArray(albumsRes.data) ? albumsRes.data : []
  const totalSongs = Number(songsRes.total) || rawSongs.length
  const totalAlbums = Number(albumsRes.total) || rawAlbums.length

  return {
    totalSongs,
    totalAlbums,
    tracks: rawSongs.map((s) => ({
      id: String(s.id || ''),
      title: String(s.title || ''),
      artist: String(s.artist || s.albumArtist || ''),
      album: String(s.album || ''),
      genre: s.genre ? String(s.genre) : undefined,
      year: typeof s.year === 'number' && s.year > 0 ? s.year : undefined,
      duration: Number(s.duration) || 0,
      playCount: typeof s.playCount === 'number' ? s.playCount : undefined,
      starred: Boolean(s.starred),
      rating: typeof s.rating === 'number' ? s.rating : undefined,
    })),
    albums: rawAlbums.map((a) => ({
      id: String(a.id || ''),
      name: String(a.name || ''),
      artist: String(a.albumArtist || a.artist || ''),
      genre: a.genre ? String(a.genre) : undefined,
      year: typeof a.maxYear === 'number' && a.maxYear > 0 ? a.maxYear : undefined,
      songCount: typeof a.songCount === 'number' ? a.songCount : undefined,
    })),
  }
}

export const NimiMusicCuratorDialog = ({ open, onClose }) => {
  const classes = useStyles()
  const dataProvider = useDataProvider()
  const notify = useNotify()
  const refresh = useRefresh()

  const [mode, setMode] = useState('playlist')
  const [promptText, setPromptText] = useState('')
  const [library, setLibrary] = useState(null)
  const [loadingLibrary, setLoadingLibrary] = useState(false)
  const [running, setRunning] = useState(false)
  const [saving, setSaving] = useState(false)
  const [outputText, setOutputText] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [draft, setDraft] = useState(null)
  const [playlistName, setPlaylistName] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const abortRef = useRef(null)

  useEffect(() => {
    const unsubscribe = subscribeNimiAccountSessionCleared(() => {
      abortRef.current?.abort()
      setOutputText('')
      setDraft(null)
      setPlaylistName('')
      setSelectedIds([])
      setErrorMessage('')
    })
    return () => {
      unsubscribe()
      abortRef.current?.abort()
    }
  }, [])

  const loadLibrary = useCallback(
    () => fetchRealLibrarySnapshot(dataProvider),
    [dataProvider],
  )

  useEffect(() => {
    if (!open) return
    let mounted = true
    setLoadingLibrary(true)
    setErrorMessage('')
    loadLibrary()
      .then((snap) => {
        if (mounted) setLibrary(snap)
      })
      .catch((err) => {
        if (mounted) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Unable to load your scanned Navidrome library.',
          )
        }
      })
      .finally(() => {
        if (mounted) setLoadingLibrary(false)
      })
    return () => {
      mounted = false
    }
  }, [open, loadLibrary])

  const handleClose = () => {
    if (running || saving) return
    onClose && onClose()
  }

  const handleCancel = () => {
    abortRef.current?.abort()
  }

  const handleRun = async () => {
    if (running || saving) return
    setErrorMessage('')
    setOutputText('')
    setDraft(null)

    let activeLibrary = library
    if (!activeLibrary) {
      setLoadingLibrary(true)
      try {
        activeLibrary = await loadLibrary()
        setLibrary(activeLibrary)
      } catch (err) {
        setLoadingLibrary(false)
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to read scanned library.',
        )
        return
      }
      setLoadingLibrary(false)
    }

    if (activeLibrary.tracks.length === 0) {
      setErrorMessage(
        'Your Navidrome library has no scanned tracks yet. Add audio files to your Music Folder and trigger a scan first.',
      )
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setRunning(true)

    try {
      const result = await runMusicCuratorStream({
        mode,
        promptText,
        library: activeLibrary,
        signal: controller.signal,
        onDelta: (text) => setOutputText(text),
      })

      if (result.status === 'completed') {
        setOutputText(result.text)
        if (result.draft) {
          setDraft(result.draft)
          setPlaylistName(result.draft.name)
          setSelectedIds([...result.draft.trackIds])
        }
      } else if (result.status === 'connection-required') {
        setErrorMessage(
          'Connect to Nimi PC in Nimi Center to run AI Music Curator, then try again.',
        )
      } else if (result.status === 'failed') {
        setErrorMessage(result.message)
      }
    } finally {
      abortRef.current = null
      setRunning(false)
    }
  }

  const toggleTrackSelection = (trackId) => {
    setSelectedIds((prev) =>
      prev.includes(trackId)
        ? prev.filter((id) => id !== trackId)
        : [...prev, trackId],
    )
  }

  const handleCreatePlaylist = async () => {
    const trimmedName = playlistName.trim()
    if (!trimmedName || selectedIds.length === 0 || saving) return

    setSaving(true)
    setErrorMessage('')
    try {
      const { json } = await subsonic.createPlaylist(trimmedName, selectedIds)
      const envelope = json?.['subsonic-response']
      if (!envelope || envelope.status !== 'ok') {
        throw new Error(
          envelope?.error?.message || 'Navidrome rejected playlist creation.',
        )
      }
      notify(`Created playlist "${trimmedName}" (${selectedIds.length} tracks)`, {
        type: 'info',
      })
      refresh()
      onClose && onClose()
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to create playlist in Navidrome.',
      )
    } finally {
      setSaving(false)
    }
  }

  const presets = mode === 'playlist' ? PLAYLIST_PRESETS : LINER_PRESETS

  return (
    <Dialog
      open={Boolean(open)}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="nimi-music-curator-title"
    >
      <DialogTitle id="nimi-music-curator-title" disableTypography className={classes.header}>
        <div className={classes.headerLeft}>
          <MdQueueMusic size={22} />
          <Typography variant="h6">AI Music Curator</Typography>
        </div>
        <div className={classes.headerRight}>
          <nimi-model-pill slot-id={MUSIC_CURATOR_SLOT_ID} />
          <IconButton
            size="small"
            aria-label="Close"
            onClick={handleClose}
            disabled={running || saving}
          >
            <MdClose size={20} />
          </IconButton>
        </div>
      </DialogTitle>
      <Divider />
      <DialogContent>
        <Tabs
          value={mode}
          onChange={(_, next) => {
            setMode(next)
            setDraft(null)
            setOutputText('')
            setErrorMessage('')
          }}
          indicatorColor="primary"
          textColor="primary"
        >
          <Tab value="playlist" label="Curate Playlist" disabled={running || saving} />
          <Tab value="liner_notes" label="Liner Notes & Taste" disabled={running || saving} />
        </Tabs>

        <Typography className={classes.infoHint}>
          {loadingLibrary
            ? 'Loading scanned Navidrome library...'
            : library
              ? `Grounded in ${library.totalSongs} scanned song(s) across ${library.totalAlbums} album(s) in your local Navidrome SQLite library.`
              : 'Reads your scanned Navidrome catalog metadata on demand.'}
        </Typography>

        <Box mt={1.5}>
          <TextField
            fullWidth
            multiline
            minRows={2}
            maxRows={5}
            variant="outlined"
            label={
              mode === 'playlist'
                ? 'Describe the mood, activity, or genre for your playlist'
                : 'Ask for album liner notes or a listening taste analysis'
            }
            placeholder={
              mode === 'playlist'
                ? 'Rainy midnight coding session with warm acoustic and mellow instrumentals'
                : 'Write liner notes for my recently added albums and highlight recurring moods'
            }
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            disabled={running || saving}
            inputProps={{ 'data-testid': 'nimi-curator-prompt' }}
          />
        </Box>

        <div className={classes.chipsRow}>
          {presets.map((preset) => (
            <Chip
              key={preset}
              size="small"
              label={preset}
              clickable
              disabled={running || saving}
              onClick={() => setPromptText(preset)}
            />
          ))}
        </div>

        <Box display="flex" alignItems="center" style={{ gap: 8 }}>
          <Button
            variant="contained"
            color="primary"
            onClick={handleRun}
            disabled={running || saving || loadingLibrary}
            startIcon={running ? <CircularProgress size={16} color="inherit" /> : null}
            data-testid="nimi-curator-run-btn"
          >
            {mode === 'playlist' ? 'Curate Playlist' : 'Generate Notes'}
          </Button>
          {running && (
            <Button
              variant="outlined"
              color="secondary"
              onClick={handleCancel}
              startIcon={<MdStop />}
            >
              Stop
            </Button>
          )}
        </Box>

        {errorMessage && <div className={classes.errorBanner}>{errorMessage}</div>}

        {(outputText || running) && (
          <div className={classes.outputBox} data-testid="nimi-curator-output">
            {outputText || 'Curating from your Navidrome library...'}
          </div>
        )}

        {mode === 'playlist' && draft && (
          <div className={classes.draftBox}>
            <Typography variant="subtitle2" gutterBottom>
              Proposed Playlist ({selectedIds.length} of {draft.tracks.length} tracks selected)
            </Typography>
            <TextField
              fullWidth
              size="small"
              variant="outlined"
              label="Playlist Name"
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              disabled={saving}
              margin="dense"
            />
            <List dense className={classes.trackList}>
              {draft.tracks.map((track) => {
                const checked = selectedIds.includes(track.id)
                return (
                  <ListItem
                    key={track.id}
                    button
                    dense
                    onClick={() => toggleTrackSelection(track.id)}
                  >
                    <ListItemIcon>
                      <Checkbox
                        edge="start"
                        checked={checked}
                        tabIndex={-1}
                        disableRipple
                        color="primary"
                      />
                    </ListItemIcon>
                    <ListItemText
                      primary={track.title}
                      secondary={`${track.artist || 'Unknown Artist'} · ${track.album || 'Unknown Album'}`}
                    />
                  </ListItem>
                )
              })}
            </List>
          </div>
        )}
      </DialogContent>
      <Divider />
      <DialogActions>
        {mode === 'playlist' && draft && (
          <Button
            variant="contained"
            color="primary"
            startIcon={
              saving ? <CircularProgress size={16} color="inherit" /> : <MdPlaylistAdd />
            }
            disabled={saving || !playlistName.trim() || selectedIds.length === 0}
            onClick={handleCreatePlaylist}
            data-testid="nimi-curator-create-playlist-btn"
          >
            Create Playlist in Navidrome
          </Button>
        )}
        <Button onClick={handleClose} disabled={running || saving}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default NimiMusicCuratorDialog
