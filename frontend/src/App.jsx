import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';

const socket = io('http://localhost:3001');

const createEmptyGrid = () => Array(10).fill(null).map(() => Array(4).fill(null));

export default function App() {
  const [roomId, setRoomId] = useState('');
  const [inputRoomId, setInputRoomId] = useState('');
  const [role, setRole] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [playerName, setPlayerName] = useState(''); 
  
  const [players, setPlayers] = useState([]);
  const [grid, setGrid] = useState(createEmptyGrid());

  useEffect(() => {
    // 🌟 消除瀏覽器預設白邊
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.backgroundColor = '#0f172a';

    // 🌟 終極殺手鐧：強制解除 React 預設 #root 的寬度限制，消滅左右兩條線！
    const rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.style.maxWidth = '100%';
      rootEl.style.margin = '0';
      rootEl.style.padding = '0';
      rootEl.style.width = '100%';
    }

    const params = new URLSearchParams(window.location.search);
    const roomFromUrl = params.get('room');
    if (roomFromUrl) setInputRoomId(roomFromUrl); 

    socket.on('room_created', (data) => {
      setRoomId(data.roomId); setRole(data.role); setIsHost(data.isHost);
      window.history.pushState({}, '', `?room=${data.roomId}`);
    });
    
    socket.on('room_joined', (data) => {
      setRoomId(data.roomId); setRole(data.role); setIsHost(data.isHost);
      window.history.pushState({}, '', `?room=${data.roomId}`);
    });

    socket.on('room_state_update', (data) => {
      setPlayers(data.players);
    });

    socket.on('promoted_to_host', () => {
      setIsHost(true);
      alert('⚠️ 原房主已離開，系統已將您升級為新房主！');
    });
    
    socket.on('update_cell', ({ row, col, role: cellRole }) => {
      setGrid(prev => {
        const newGrid = prev.map(r => [...r]); 
        newGrid[row][col] = cellRole;
        return newGrid;
      });
    });
    
    socket.on('reset_grid', () => setGrid(createEmptyGrid()));
    socket.on('error', (msg) => alert(msg));

    return () => {
      socket.off('room_created'); socket.off('room_joined');
      socket.off('room_state_update'); socket.off('update_cell'); 
      socket.off('reset_grid'); socket.off('error'); socket.off('promoted_to_host');
    };
  }, []);

  const handleCellClick = (row, col) => {
    if (!roomId || !role) return;
    const currentCellRole = grid[row][col];
    const newRole = (currentCellRole === role) ? null : role;
    
    setGrid(prev => {
      const newGrid = prev.map(r => [...r]);
      newGrid[row][col] = newRole;
      return newGrid;
    });
    socket.emit('color_cell', { roomId, row, col, role: newRole });
  };

  const handleCreateRoom = () => {
    if (!playerName.trim()) return alert('請先輸入你的名字！');
    socket.emit('create_room', { playerName: playerName.trim() });
  };

  const handleJoinClick = () => {
    if (!playerName.trim()) return alert('請先輸入你的名字！');
    let codeToJoin = inputRoomId.trim();
    try {
      const parsedUrl = new URL(codeToJoin);
      const urlRoom = parsedUrl.searchParams.get('room');
      if (urlRoom) codeToJoin = urlRoom; 
    } catch (e) {}

    if (codeToJoin) {
      socket.emit('join_room', { roomId: codeToJoin, playerName: playerName.trim() });
    } else {
      alert('請輸入有效的房號！');
    }
  };

  const handleColorChange = (e) => {
    const newColor = e.target.value;
    socket.emit('change_color', { roomId, color: newColor });
  };

  const handleCopyLink = () => {
    const link = `${window.location.origin}?room=${roomId}`;
    navigator.clipboard.writeText(link).then(() => alert('✅ 房間連結已複製！'))
      .catch(() => alert('複製失敗，請手動複製網址列。'));
  };

  const myData = players.find(p => p.role === role);
  const myColor = myData ? myData.color : '#ffffff';

  if (!roomId) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: '#0f172a', color: '#f8fafc', padding: '40px 20px', boxSizing: 'border-box', fontFamily: 'sans-serif' }}>
        <div style={{ maxWidth: '400px', margin: '0 auto' }}>
          <h2 style={{ textAlign: 'center', color: '#38bdf8' }}>Artale - Romeo & Juliet 輔助程式</h2>
          
          <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#1e293b', borderRadius: '8px', border: '1px solid #334155' }}>
            <p style={{ margin: '0 0 10px 0', fontWeight: 'bold' }}>1. 請先輸入你的名字：</p>
            <input 
              value={playerName} 
              onChange={e => setPlayerName(e.target.value)} 
              placeholder="最多 20 字元" 
              maxLength={20} 
              style={{ padding: '10px', width: '100%', boxSizing: 'border-box', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#f8fafc', fontSize: '24px', fontWeight: 'bold' }}
            />
          </div>

          <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#1e293b', borderRadius: '8px', border: '1px solid #059669' }}>
            <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#34d399' }}>2. 加入已有房間：</p>
            <input 
              value={inputRoomId} 
              onChange={e => setInputRoomId(e.target.value)} 
              placeholder="輸入房號或貼上網址" 
              style={{ padding: '12px', width: '100%', boxSizing: 'border-box', marginBottom: '10px', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#f8fafc', fontSize: '18px' }}
            />
            <button type="button" onClick={handleJoinClick} style={{ padding: '12px', width: '100%', cursor: 'pointer', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '4px', fontSize: '18px', fontWeight: 'bold' }}>
              加入房間
            </button>
          </div>
          
          <hr style={{ margin: '30px 0', borderTop: '1px dashed #475569' }}/>
          
          <div>
            <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#94a3b8' }}>或者，你也可以：</p>
            <button type="button" onClick={handleCreateRoom} style={{ padding: '10px 16px', width: '100%', cursor: 'pointer', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', fontSize: '16px' }}>
              建立新房間 (成為房主)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0f172a', color: '#f8fafc', padding: '40px 20px', boxSizing: 'border-box', fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      
      <div style={{ 
        width: '100%', 
        maxWidth: '500px', 
        backgroundColor: '#1e293b', 
        border: '2px solid #3b82f6', 
        borderRadius: '16px', 
        padding: '30px 20px', 
        boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center',
        boxSizing: 'border-box'
      }}>
        
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px', marginBottom: '25px', width: '100%' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            房號: <strong style={{ color: '#38bdf8' }}>{roomId}</strong> | 
            玩家: <span style={{ color: myColor, textShadow: '0 0 5px rgba(0,0,0,0.5)' }}>{playerName}</span> {isHost && '(房主)'}
          </h3>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', backgroundColor: '#0f172a', border: '1px solid #334155', padding: '6px 10px', borderRadius: '6px' }}>
              <span style={{ fontSize: '14px', color: '#cbd5e1' }}>自訂顏色:</span>
              <input 
                type="color" 
                value={myColor} 
                onChange={handleColorChange} 
                style={{ cursor: 'pointer', border: 'none', padding: '0', width: '25px', height: '25px', backgroundColor: 'transparent' }}
              />
            </div>

            <button type="button" onClick={handleCopyLink} style={{ padding: '8px 14px', cursor: 'pointer', backgroundColor: '#334155', color: '#f8fafc', border: '1px solid #475569', borderRadius: '6px', fontWeight: 'bold' }}>
              🔗 複製邀請連結
            </button>

            {/* 👇 加入了 confirm 確認視窗的邏輯 */}
            <button 
              type="button" 
              onClick={() => {
                if (window.confirm('確定要離開並重設嗎？')) {
                  window.location.href = window.location.origin;
                }
              }} 
              style={{ padding: '8px 14px', cursor: 'pointer', backgroundColor: '#f43f5e', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold' }}
            >
              🚫 重設/離開
            </button>
          </div>
        </div>
        
        <div style={{ width: '100%', marginBottom: '30px', padding: '15px', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px', boxSizing: 'border-box' }}>
          <h4 style={{ margin: '0 0 10px 0', color: '#cbd5e1' }}>目前玩家列表：</h4>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {players.map((p, index) => (
              <li key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <span style={{ fontWeight: 'bold', color: '#94a3b8' }}>{index + 1}.</span> 
                <span>{p.name}</span>
                {p.isHost && (
                  <span style={{ fontSize: '11px', color: '#fbbf24', border: '1px solid #fbbf24', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                    房主
                  </span>
                )}
                <div style={{ width: '15px', height: '15px', backgroundColor: p.color, borderRadius: '3px', border: '1px solid #cbd5e1' }}></div>
                {p.id === socket.id && <span style={{ fontSize: '12px', color: '#64748b' }}>(你)</span>}
              </li>
            ))}
          </ul>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
          {isHost && (
            <button type="button" onClick={() => socket.emit('clear_grid', { roomId })} style={{ marginBottom: '20px', padding: '10px 20px', cursor: 'pointer', backgroundColor: '#7f1d1d', color: '#fecaca', border: '1px solid #ef4444', borderRadius: '6px', fontWeight: 'bold', transition: '0.2s' }}>
              🗑️ 清空全部格子
            </button>
          )}
          
          <div style={{ display: 'flex' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginRight: '10px' }}>
              {grid.map((_, rIdx) => (
                <div key={`label-${rIdx}`} style={{ height: '50px', width: '35px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', fontSize: '14px', color: '#94a3b8', fontWeight: 'bold' }}>
                  L{10 - rIdx}
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 50px)', gap: '4px' }}>
              {grid.map((rowArr, rIdx) =>
                rowArr.map((cellValue, cIdx) => {
                  const cellPlayer = players.find(p => p.role === cellValue);
                  const bgColor = cellPlayer ? cellPlayer.color : '#334155';
                  const displayName = cellPlayer ? cellPlayer.name : '';

                  return (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      onClick={() => handleCellClick(rIdx, cIdx)}
                      style={{
                        position: 'relative', width: '50px', height: '50px', boxSizing: 'border-box',
                        border: '1px solid #475569', backgroundColor: bgColor, cursor: 'pointer', borderRadius: '4px',
                        boxShadow: cellValue ? 'inset 0 0 10px rgba(0,0,0,0.4)' : 'none'
                      }}
                    >
                      {displayName && (
                        <div style={{
                          position: 'absolute', bottom: '2px', left: '2px', right: '2px',
                          color: 'white', fontSize: '11px', textAlign: 'center',
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          textShadow: '0px 0px 3px rgba(0,0,0,0.9)' 
                        }}>
                          {displayName}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}