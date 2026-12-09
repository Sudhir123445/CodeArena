# CodeArena

CodeArena is an online judge for C++17, Java 21, and Python 3.11. Solve problems in a Monaco editor, submit solutions against hidden test cases, and follow standings for practice and contests. Administrators can publish problems, manage test cases, and create contests from the dashboard.

## Run locally

Use Docker Desktop in Linux-container mode and Node.js to generate local configuration. From the project directory:

```powershell
node setup-env.cjs
docker pull gcc:12
docker pull eclipse-temurin:21-jdk
docker pull python:3.11
docker compose up --build -d
```

Open [CodeArena](http://localhost:5173). Compose initializes PostgreSQL and adds **Add Two Integers** with sample and hidden cases. Create an account and open the problem to try this Python solution:

```python
a, b = map(int, input().split())
print(a + b)
```

The editor displays the verdict after judging. Previous submissions are listed under **Submissions**.

## Run a contest

Create an account and promote it from the project directory:

```powershell
docker compose exec server node scripts/make_admin.js your_username
```

Sign out and back in to load the administrator role. Open **Admin → Create Contest**, choose published problems with test cases, and set the start and end times. Participants register on the contest page and submit through its problem links while the contest is active.

ICPC contests award one point per solved problem and apply a 20-minute penalty for each judged wrong attempt before the first accepted submission. IOI contests award each problem's full configured points when all its test cases pass.

## Local services

- **React and Nginx** serve the application and proxy API requests on port 5173. The editor loads Monaco assets from a CDN.
- **Express and PostgreSQL** handle accounts, problems, contests, submission history, and migrations.
- **The judge worker** authenticates requests from the API and runs submissions in disposable Docker containers. Execution uses an unprivileged user, no network, and resource limits. Its Docker socket access is intended for a trusted local machine.

Check service status and logs with:

```powershell
docker compose ps
docker compose logs server judge
docker compose down
```

The last command stops CodeArena and retains the database volume. The generated `.env` contains local credentials and is ignored by Git.
