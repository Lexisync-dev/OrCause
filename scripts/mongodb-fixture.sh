# Source only from isolated test harnesses. The caller owns container cleanup.
start_mongodb_fixture(){
 export MONGO_INITDB_ROOT_USERNAME=fixture_admin MONGO_INITDB_ROOT_PASSWORD="$(openssl rand -hex 24)"
 export MONGODB_FIXTURE_PASSWORD="$(openssl rand -hex 24)"
 mongo=$("$engine" run --rm -d -e MONGO_INITDB_ROOT_USERNAME -e MONGO_INITDB_ROOT_PASSWORD -e MONGODB_FIXTURE_PASSWORD -p 127.0.0.1::27017 --entrypoint bash docker.io/library/mongo:8.0 -ec '
 umask 077
 openssl rand -base64 512 > /tmp/repl-key
 chown mongodb /tmp/repl-key /data/db
 exec gosu mongodb mongod --bind_ip_all --replSet demo --keyFile /tmp/repl-key')
 MONGODB_FIXTURE_PORT=$("$engine" port "$mongo" 27017/tcp | cut -d: -f2)
 [[ "$MONGODB_FIXTURE_PORT" =~ ^[0-9]+$ ]]
 export MONGODB_FIXTURE_PORT
 for i in {1..45};do
 if "$engine" exec "$mongo" mongosh --quiet --eval 'db.adminCommand({ping:1})' >/dev/null 2>&1; then break;fi
 sleep 1
 done
 "$engine" exec "$mongo" mongosh --quiet --eval '
 rs.initiate({_id:"demo",members:[{_id:0,host:"localhost:27017"}]});
 for(let i=0;i<60&&!db.hello().isWritablePrimary;i++)sleep(500);
 const admin=db.getSiblingDB("admin");
 admin.createUser({user:process.env.MONGO_INITDB_ROOT_USERNAME,pwd:process.env.MONGO_INITDB_ROOT_PASSWORD,roles:["root"]});
 admin.auth(process.env.MONGO_INITDB_ROOT_USERNAME,process.env.MONGO_INITDB_ROOT_PASSWORD);
 const sales=db.getSiblingDB("sales");
 sales.createUser({user:"app_writer",pwd:process.env.MONGODB_FIXTURE_PASSWORD,roles:["readWrite"]});
 sales.createCollection("orders");
 ' >/dev/null
 unset MONGO_INITDB_ROOT_PASSWORD
}
