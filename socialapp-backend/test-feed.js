fetch('http://localhost:5000/api/posts/feed', {
  headers: {
    'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MywidXNlcm5hbWUiOiJoYXJ2ZXl5eSIsImVtYWlsIjoic3RldmU5OUBnbWFpbC5jb20iLCJpYXQiOjE3NzkwNzQzMDMsImV4cCI6MTc3OTY3OTEwM30.Batss3aM3BrTNHZjEndYhJHwhmQQuEdFYQ5tlxykTo0'
  }
})
.then(r => r.json())
.then(console.log)
.catch(console.error);
